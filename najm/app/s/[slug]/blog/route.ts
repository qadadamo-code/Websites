import { sbAnon } from '@/lib/supabase/server';
import { themeOf, blogDoc, esc, dateText, sitePaths, HTML_HEADERS } from '@/lib/blog';
export const revalidate = 60;

type Row = { slug: string; title: string; excerpt: string; image: string | null; published_at: string; category: string | null };

/** The site's blog: every article the owner published from the content tools. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const sb = sbAnon();
  const [{ data: brain }, { data: posts }] = await Promise.all([sb.rpc('najm_site_brain', { p_slug: slug }), sb.rpc('najm_site_posts', { p_slug: slug })]);
  const b = Array.isArray(brain) ? brain[0] : brain;
  if (!b) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const th = themeOf(b);
  const { origin, home, blog } = sitePaths(req, slug);
  const all = (Array.isArray(posts) ? posts : []) as Row[];
  const ar = th.rtl;
  const cats = [...new Set(all.map((p) => p.category).filter((c): c is string => !!c))].slice(0, 20);
  const cat = new URL(req.url).searchParams.get('c') || '';
  const list = cat && cats.includes(cat) ? all.filter((p) => p.category === cat) : all;
  const chips = cats.length ? `<nav class="chips"><a href="${esc(blog)}"${!cat || !cats.includes(cat) ? ' class="on"' : ''}>${ar ? 'الكل' : 'All'}</a>${cats.map((c) => `<a href="${esc(blog)}?c=${encodeURIComponent(c)}"${c === cat ? ' class="on"' : ''}>${esc(c)}</a>`).join('')}</nav>` : '';
  const consentText = ar ? `أوافق على أن يرسل لي ${th.name} مقالات وعروضاً بالبريد، ويمكنني إلغاء الاشتراك في أي وقت من الرابط في كل رسالة.` : `I agree that ${th.name} may email me articles and offers. I can unsubscribe at any time from the link in every email.`;
  const sub = `<form class="sub" id="najm-sub" action="${esc(blog)}/subscribe" method="post"><b>${ar ? 'تصلك مقالاتنا الجديدة على بريدك' : 'Get new articles by email'}</b>
<div class="row"><input type="email" name="email" required maxlength="200" dir="ltr" placeholder="name@example.com" aria-label="${ar ? 'بريدك الإلكتروني' : 'Your email'}"><button class="btn" type="submit">${ar ? 'اشترك' : 'Subscribe'}</button></div>
<label class="ok"><input type="checkbox" name="consent" value="yes" required> <span>${esc(consentText)}</span></label><input type="hidden" name="consent_text" value="${esc(consentText)}"><p class="msg" role="status"></p></form>
<script>(function(){var f=document.getElementById('najm-sub');if(!f)return;f.addEventListener('submit',function(e){e.preventDefault();var m=f.querySelector('.msg'),b=f.querySelector('button');b.disabled=true;var d=new URLSearchParams(new FormData(f));fetch(f.action,{method:'POST',body:d}).then(function(r){return r.json()}).then(function(j){m.textContent=j.ok?${JSON.stringify(ar ? 'تم الاشتراك. شكراً لك.' : 'You are subscribed. Thank you.')}:${JSON.stringify(ar ? 'تعذّر الاشتراك. تأكد من البريد والموافقة ثم حاول مرة أخرى.' : 'Could not subscribe. Check the email and consent, then try again.')};if(j.ok)f.reset()}).catch(function(){m.textContent=${JSON.stringify(ar ? 'تعذّر الاتصال. حاول مرة أخرى.' : 'Connection failed. Try again.')}}).finally(function(){b.disabled=false})})})();</script>`;
  const cards = list.map((p) => `<a class="card" href="${esc(`${blog}/${encodeURIComponent(p.slug)}`)}"><div class="im">${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : ''}</div><div class="bd"><time datetime="${esc(p.published_at)}">${esc(dateText(p.published_at, th.lang))}</time><h2>${esc(p.title)}</h2><p>${esc(p.excerpt)}${p.excerpt.length >= 218 ? '…' : ''}</p></div></a>`).join('');
  const title = `${ar ? 'المدونة' : 'Blog'} | ${th.name}`;
  const desc = ar ? `مقالات ونصائح من ${th.name}.` : `Articles and tips from ${th.name}.`;
  const body = `<section class="hero"><small>${ar ? 'المدونة' : 'Blog'}</small><h1>${esc(th.name)}</h1><p>${esc(desc)}</p></section>
${chips}${list.length ? `<div class="grid">${cards}</div>` : `<div class="empty">${ar ? 'لا توجد مقالات منشورة بعد.' : 'No articles yet.'}</div>`}${sub}`;
  return new Response(blogDoc({ theme: th, title, desc, canonical: origin + blog + (cat && cats.includes(cat) ? '?c=' + encodeURIComponent(cat) : ''), home, blog, body, image: list.find((p) => p.image)?.image || undefined }), { headers: HTML_HEADERS });
}
