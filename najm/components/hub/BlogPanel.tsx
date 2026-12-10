'use client';
import { useCallback, useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { SITES_ORIGIN } from '@/lib/env';
import './hub.css';

type Art = { key: string; title: string; caption: string; image: string; at: string };
type Post = { id: number; slug: string; source: string | null };
const slugify = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 70);

/** Blog articles written by the content tools, each with Publish and Unpublish on the site's blog. */
export function BlogPanel({ projectId, slug, published, refresh, domain }: { projectId: string; slug: string | null; published: boolean; refresh: number; domain?: string | null }) {
  const { t } = useUI();
  const [arts, setArts] = useState<Art[] | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState('');
  const [err, setErr] = useState('');
  const base = domain ? 'https://' + domain : slug ? `${SITES_ORIGIN}/s/${slug}` : '';

  const load = useCallback(async () => {
    const s = sb();
    const [{ data: c }, { data: ps }] = await Promise.all([
      s.from('najm_content').select('id,content,created_at').eq('project_id', projectId).eq('kind', 'blog').order('id', { ascending: false }).limit(15),
      s.from('najm_posts').select('id,slug,source').eq('project_id', projectId),
    ]);
    const list: Art[] = [];
    for (const row of c || []) {
      const items = ((row.content as { items?: { title: string; caption: string; image: string }[] })?.items) || [];
      items.forEach((it, i) => list.push({ key: `${row.id}:${i}`, title: it.title, caption: it.caption, image: it.image, at: row.created_at }));
    }
    setArts(list); setPosts((ps as Post[]) || []);
  }, [projectId]);
  useEffect(() => { load(); }, [load, refresh]);

  async function publish(a: Art) {
    setBusy(a.key); setErr('');
    const { error } = await sb().rpc('najm_publish_post', { p_project: projectId, p_title: a.title, p_body: a.caption, p_image: /^https:\/\//.test(a.image) ? a.image : null, p_source: a.key, p_slug: slugify(a.title) });
    setBusy('');
    if (error) { setErr(error.message.includes('LIMIT') ? t('وصلت إلى الحد الأقصى للمقالات المنشورة.', 'You reached the limit of published articles.') : t('تعذّر النشر. حاول مرة أخرى.', 'Could not publish. Try again.')); return; }
    load();
  }
  async function unpublish(p: Post) {
    setBusy(String(p.id)); setErr('');
    const { error } = await sb().from('najm_posts').delete().eq('id', p.id);
    setBusy(''); if (error) setErr(t('تعذّر إلغاء النشر.', 'Could not unpublish.')); load();
  }

  if (!arts) return <p className="muted">{t('جارٍ تحميل المقالات…', 'Loading articles…')}</p>;
  return (
    <div className="bp-list">
      <p className="hx-note">{published && base
        ? <>{t('المقالات التي تنشرها تظهر في مدونة موقعك على الرابط: ', 'Articles you publish appear on your site’s blog at: ')}<a href={base + '/blog'} target="_blank" rel="noopener" dir="ltr">{base.replace(/^https:\/\//, '') + '/blog'}</a>{t('. لإضافة رابط «المدونة» إلى قائمة موقعك اطلبه من نجم في المحرر.', '. To add a Blog link to your site menu, ask Najm in the editor.')}</>
        : t('انشر موقعك أولاً لتظهر المدونة للزوار. تستطيع نشر المقالات الآن وستظهر فور نشر الموقع.', 'Publish your site first so visitors can see the blog. You can publish articles now; they appear once the site is live.')}</p>
      {err && <div className="err">{err}</div>}
      {arts.length === 0 && <p className="muted">{t('لا توجد مقالات بعد. اكتب موضوعاً واضغط «أنشئ المحتوى».', 'No articles yet. Enter a topic and press Generate.')}</p>}
      {arts.map((a) => {
        const post = posts.find((p) => p.source === a.key);
        return (
          <div key={a.key} className="bp-item">
            <div className="bp-h"><b dir="auto">{a.title}</b>{post && <span className="badge live">{t('منشور', 'Published')}</span>}</div>
            {open === a.key ? <p className="bp-more" dir="auto">{a.caption}</p> : <p dir="auto">{a.caption.slice(0, 220)}{a.caption.length > 220 ? '…' : ''}</p>}
            <div className="hx-acts">
              {post
                ? <><button className="btn btn-ghost sm" disabled={!!busy} onClick={() => unpublish(post)}>{busy === String(post.id) ? '…' : t('إلغاء النشر', 'Unpublish')}</button>
                  {base && published && <a className="btn btn-ghost sm" href={`${base}/blog/${encodeURIComponent(post.slug)}`} target="_blank" rel="noopener">{t('افتح المقال', 'Open article')}</a>}
                  <button className="btn btn-ghost sm" disabled={!!busy} onClick={() => publish(a)}>{t('حدّث المنشور', 'Update')}</button></>
                : <button className="btn btn-mint sm" disabled={!!busy} onClick={() => publish(a)}>{busy === a.key ? '…' : t('انشر في المدونة', 'Publish')}</button>}
              <button className="btn btn-ghost sm" onClick={() => setOpen(open === a.key ? '' : a.key)}>{open === a.key ? t('إخفاء', 'Hide') : t('اقرأ كاملاً', 'Read all')}</button>
              <button className="btn btn-ghost sm" onClick={() => navigator.clipboard.writeText(`${a.title}\n\n${a.caption}`)}>{t('انسخ', 'Copy')}</button>
            </div>
          </div>);
      })}
    </div>
  );
}
