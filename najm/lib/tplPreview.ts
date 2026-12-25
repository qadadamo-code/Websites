import type { Template } from '@/lib/templates';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

/** The parts a template promises (sections, pages or screens), read from its brief: the list after the first colon. */
export function tplParts(x: Template): string[] {
  const body = x.prompt.slice(x.prompt.indexOf(':') + 1);
  const first = body.split(/[.\n]/)[0] || body;
  const items = first.split('،').map((s) => s.trim()).filter((s) => s.length > 2);
  // «و» joins items («…، والأسعار»، «…، وتقرير»): drop it before «ال» and on the last item, keep it in words like «وجبات» elsewhere.
  return items.map((s, i) => s.replace(i === items.length - 1 && items.length > 1 ? /^و(?=\S)/ : /^و(?=ال)/, '').trim()).slice(0, 8);
}

/** A quick, self-contained look at a template in its own colours and layout: no scripts, no outside files, nothing
 *  generated. It shows the shape of the site; Najm writes the real content, photos and features when the owner starts. */
export function tplPreviewHtml(x: Template, accent?: string): string {
  const ac = accent || x.ac;
  const parts = tplParts(x);
  const sections = parts.filter((p) => !/^(واجهة|صفحة رئيسية)/.test(p));
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `<i class="ln" style="width:${[92, 76, 84, 60][i % 4]}%"></i>`).join('');
  const card = (k: number) => `<div class="cd"><div class="ph" style="--d:${k * 37}deg"></div><b class="ln h" style="width:${[70, 58, 64][k % 3]}%"></b>${lines(2)}</div>`;
  const sys = x.kind === 'system';
  const main = sys
    ? `<div class="app"><aside>${[x.ar, ...sections].slice(0, 7).map((s, i) => `<span class="${i === 1 ? 'on' : ''}">${esc(s.slice(0, 26))}</span>`).join('')}</aside>
        <section class="dash"><h2>${esc(sections[0] || x.ar)}</h2><div class="kp">${[0, 1, 2, 3].map(() => `<div><i class="ln" style="width:50%"></i><b></b></div>`).join('')}</div>
        <div class="tb">${[0, 1, 2, 3, 4, 5].map(() => `<div class="tr"><i class="dot"></i>${lines(3)}<em></em></div>`).join('')}</div></section></div>`
    : `<header class="hero hero-${x.layout}"><div class="tx"><span class="pill">${esc(x.ar)}</span><h1>${esc(x.dAr)}</h1>
         <div class="bt"><a>ابدأ الآن</a><a class="gh">تواصل معنا</a></div></div>${x.layout === 'split' || x.layout === 'hero' || x.layout === 'land' ? '<div class="art"><div class="ph big"></div></div>' : ''}</header>
       ${sections.map((s, i) => `<section class="sc ${i % 2 ? 'alt' : ''}"><h2>${esc(s)}</h2><div class="gr g${x.layout === 'menu' ? 'l' : ''}">${[0, 1, 2].map((k) => card(i + k)).join('')}</div></section>`).join('')}
       <section class="cta"><h2>جاهز تبدأ؟</h2><a>تواصل معنا الآن</a></section>`;
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
*{box-sizing:border-box;margin:0}body{font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:${x.bg};color:${x.fg};line-height:1.7}
a{cursor:default}nav{display:flex;align-items:center;gap:18px;padding:16px 6vw;position:sticky;top:0;background:${x.bg};border-bottom:1px solid color-mix(in srgb,${x.fg} 10%,transparent);z-index:2}
nav b{font-size:17px;flex:1}nav i{width:46px;height:7px;border-radius:9px;background:${x.fg};opacity:.25}nav a{background:${ac};color:#fff;padding:8px 16px;border-radius:99px;font-size:13px;font-weight:700}
.logo{width:30px;height:30px;border-radius:9px;background:${ac}}
.hero{display:flex;gap:5vw;align-items:center;padding:9vh 6vw 8vh}.hero .tx{flex:1.1}.hero-hero,.hero-land,.hero-grid,.hero-menu,.hero-cards,.hero-port,.hero-book{text-align:center}.hero-hero .tx,.hero-land .tx{max-width:760px;margin:auto}
.pill{display:inline-block;font-size:12px;font-weight:700;padding:5px 12px;border-radius:99px;background:color-mix(in srgb,${ac} 18%,transparent);color:${ac};margin-bottom:14px}
h1{font-size:clamp(26px,4.4vw,46px);line-height:1.25;margin-bottom:12px}.hero p{opacity:.75;font-size:16px;max-width:560px}.hero-hero p,.hero-land p,.hero-grid p,.hero-menu p,.hero-cards p,.hero-port p,.hero-book p{margin:auto}
.bt{display:flex;gap:10px;margin-top:22px;flex-wrap:wrap}.hero-hero .bt,.hero-land .bt,.hero-grid .bt,.hero-menu .bt,.hero-cards .bt,.hero-port .bt,.hero-book .bt{justify-content:center}
.bt a,.cta a{background:${ac};color:#fff;padding:12px 22px;border-radius:12px;font-weight:700;font-size:14px}.bt a.gh{background:transparent;color:inherit;border:1.5px solid color-mix(in srgb,${x.fg} 25%,transparent)}
.art{flex:1}.hero-hero .art,.hero-land .art{display:none}
.ph{aspect-ratio:4/3;border-radius:16px;background:linear-gradient(var(--d,135deg),color-mix(in srgb,${ac} 55%,${x.bg}),color-mix(in srgb,${ac} 15%,${x.bg}))}.ph.big{aspect-ratio:5/4;border-radius:24px}
.sc{padding:7vh 6vw}.sc.alt{background:color-mix(in srgb,${x.fg} 4%,${x.bg})}.sc h2,.cta h2{font-size:clamp(20px,2.6vw,28px);margin-bottom:22px}
.gr{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:18px}.gl{grid-template-columns:1fr}.gl .cd{display:grid;grid-template-columns:90px 1fr;column-gap:16px}.gl .cd .ph{grid-row:span 3;aspect-ratio:1}
.cd{background:color-mix(in srgb,${x.fg} 5%,${x.bg});border:1px solid color-mix(in srgb,${x.fg} 9%,transparent);border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:9px}.gl .cd{display:grid}
.ln{display:block;height:8px;border-radius:9px;background:${x.fg};opacity:.18}.ln.h{height:12px;opacity:.55}
.cta{text-align:center;padding:9vh 6vw;background:${ac};color:#fff}.cta a{background:#fff;color:${ac};display:inline-block}
footer{padding:22px 6vw;font-size:13px;opacity:.6;display:flex;justify-content:space-between}
.app{display:grid;grid-template-columns:220px 1fr;min-height:80vh}aside{padding:18px;display:flex;flex-direction:column;gap:6px;border-inline-end:1px solid color-mix(in srgb,${x.fg} 10%,transparent)}
aside span{padding:9px 12px;border-radius:10px;font-size:13.5px;opacity:.75}aside span.on{background:color-mix(in srgb,${ac} 16%,transparent);color:${ac};opacity:1;font-weight:700}
.dash{padding:24px}.dash h2{margin-bottom:16px;font-size:22px}.kp{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:18px}
.kp div{padding:14px;border-radius:14px;background:color-mix(in srgb,${x.fg} 5%,${x.bg});display:flex;flex-direction:column;gap:10px}.kp b{display:block;height:20px;width:60%;border-radius:6px;background:${ac}}
.tb{border:1px solid color-mix(in srgb,${x.fg} 10%,transparent);border-radius:14px;overflow:hidden}.tr{display:grid;grid-template-columns:14px 2fr 1fr 1fr 60px;gap:16px;align-items:center;padding:13px 16px;border-bottom:1px solid color-mix(in srgb,${x.fg} 7%,transparent)}
.dot{width:10px;height:10px;border-radius:50%;background:${ac}}.tr em{height:22px;border-radius:99px;background:color-mix(in srgb,${ac} 22%,transparent)}
@media(max-width:640px){nav i{display:none}.hero{flex-direction:column;text-align:center}.hero p{margin:auto}.bt{justify-content:center}.app{grid-template-columns:1fr}aside{flex-direction:row;overflow:auto;border:0;scrollbar-width:none}aside::-webkit-scrollbar{display:none}aside span{white-space:nowrap}.kp{grid-template-columns:1fr 1fr}.tr{grid-template-columns:14px 1fr 60px}.tr .ln:nth-of-type(n+2){display:none}}
</style></head><body><nav><span class="logo"></span><b>${esc(x.ar)}</b><i></i><i></i><i></i><a>${sys ? 'دخول' : 'تواصل'}</a></nav>${main}<footer><span>${esc(x.ar)}</span><span>© ${new Date().getFullYear()}</span></footer></body></html>`;
}
