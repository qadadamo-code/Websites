'use client';
import { useCallback, useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { siteUrl } from '@/lib/env';
import './hub.css';

type Art = { key: string; title: string; caption: string; image: string; at: string };
type Post = { id: number; slug: string; source: string | null; status: 'live' | 'draft' | 'review'; category: string | null; published_at: string };
type Sub = { id: number; email: string; token: string; created_at: string; unsubscribed_at: string | null };
/** A timestamp as the value of a datetime-local input, in the viewer's own time. */
const localInput = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const slugify = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 70);

/** Blog articles written by the content tools, each with Publish and Unpublish on the site's blog. */
export function BlogPanel({ projectId, slug, published, refresh, domain }: { projectId: string; slug: string | null; published: boolean; refresh: number; domain?: string | null }) {
  const { t } = useUI();
  const [arts, setArts] = useState<Art[] | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState('');
  const [err, setErr] = useState('');
  const [meta, setMeta] = useState<{ id: number; status: Post['status']; category: string; at: string } | null>(null);
  const [subs, setSubs] = useState<Sub[]>([]);
  const base = domain ? 'https://' + domain : slug ? siteUrl(slug) : '';

  const load = useCallback(async () => {
    const s = sb();
    const [{ data: c }, { data: ps }, { data: ss }] = await Promise.all([
      s.from('najm_content').select('id,content,created_at').eq('project_id', projectId).eq('kind', 'blog').order('id', { ascending: false }).limit(15),
      s.from('najm_posts').select('id,slug,source,status,category,published_at').eq('project_id', projectId),
      s.from('najm_subscribers').select('id,email,token,created_at,unsubscribed_at').eq('project_id', projectId).order('id', { ascending: false }).limit(5000),
    ]);
    setSubs((ss as Sub[]) || []);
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

  async function saveMeta() {
    if (!meta) return;
    setBusy('m' + meta.id); setErr('');
    const at = meta.at ? new Date(meta.at) : null;
    const { error } = await sb().rpc('najm_post_meta', { p_id: meta.id, p_category: meta.category, p_status: meta.status, p_publish_at: at && !isNaN(at.getTime()) ? at.toISOString() : null });
    setBusy('');
    if (error) { setErr(error.message.includes('BAD_DATE') ? t('اختر موعداً خلال سنة من اليوم.', 'Pick a time within a year from today.') : t('تعذّر حفظ الإعدادات.', 'Could not save the settings.')); return; }
    setMeta(null); load();
  }
  function exportSubs() {
    const live = subs.filter((x) => !x.unsubscribed_at);
    const link = (tok: string) => (base ? base : '') + '/blog/subscribe?t=' + tok;
    const rows = [['email', 'subscribed_at', 'unsubscribe_link'], ...live.map((x) => [x.email, x.created_at, link(x.token)])];
    const csv = rows.map((r) => r.map((v) => '"' + String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"').join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'subscribers.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function removeSub(id: number) {
    setBusy('s' + id);
    await sb().from('najm_subscribers').delete().eq('id', id);
    setBusy(''); load();
  }
  const statusLabel = (p: Post) => p.status === 'draft' ? t('مسودة', 'Draft') : p.status === 'review' ? t('بانتظار المراجعة', 'In review') : new Date(p.published_at) > new Date() ? t('مجدول', 'Scheduled') : t('منشور', 'Published');
  const liveSubs = subs.filter((x) => !x.unsubscribed_at);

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
            <div className="bp-h"><b dir="auto">{a.title}</b>{post && <span className={'badge' + (post.status === 'live' && new Date(post.published_at) <= new Date() ? ' live' : '')}>{statusLabel(post)}</span>}</div>
            {post && (post.category || new Date(post.published_at) > new Date()) && <small className="muted">{post.category ? t('التصنيف: ', 'Category: ') + post.category : ''}{post.category && new Date(post.published_at) > new Date() ? ' · ' : ''}{new Date(post.published_at) > new Date() ? t('يُنشر في ', 'Goes live ') + new Date(post.published_at).toLocaleString() : ''}</small>}
            {post && meta?.id === post.id && (
              <div className="bp-meta">
                <label>{t('الحالة', 'Status')}<select value={meta.status} onChange={(e) => setMeta({ ...meta, status: e.target.value as Post['status'] })}><option value="live">{t('منشور (أو مجدول)', 'Published (or scheduled)')}</option><option value="review">{t('بانتظار المراجعة', 'In review')}</option><option value="draft">{t('مسودة', 'Draft')}</option></select></label>
                <label>{t('التصنيف', 'Category')}<input value={meta.category} maxLength={40} dir="auto" placeholder={t('مثال: نصائح', 'e.g. Tips')} onChange={(e) => setMeta({ ...meta, category: e.target.value })} /></label>
                <label>{t('موعد النشر', 'Publish time')}<input type="datetime-local" value={meta.at} onChange={(e) => setMeta({ ...meta, at: e.target.value })} /></label>
                <p className="muted">{t('اختر موعداً لاحقاً لجدولة المقال، فيظهر في المدونة وحده عند حلول الموعد. المسودة والمقال بانتظار المراجعة لا يظهران للزوار.', 'Pick a later time to schedule the article; it appears on the blog by itself at that time. Drafts and articles in review are hidden from visitors.')}</p>
                <div className="hx-acts"><button className="btn btn-mint sm" disabled={!!busy} onClick={saveMeta}>{busy === 'm' + post.id ? '…' : t('احفظ', 'Save')}</button><button className="btn btn-ghost sm" onClick={() => setMeta(null)}>{t('إلغاء', 'Cancel')}</button></div>
              </div>)}
            {open === a.key ? <p className="bp-more" dir="auto">{a.caption}</p> : <p dir="auto">{a.caption.slice(0, 220)}{a.caption.length > 220 ? '…' : ''}</p>}
            <div className="hx-acts">
              {post
                ? <><button className="btn btn-ghost sm" disabled={!!busy} onClick={() => unpublish(post)}>{busy === String(post.id) ? '…' : t('إلغاء النشر', 'Unpublish')}</button>
                  {base && published && <a className="btn btn-ghost sm" href={`${base}/blog/${encodeURIComponent(post.slug)}`} target="_blank" rel="noopener">{t('افتح المقال', 'Open article')}</a>}
                  <button className="btn btn-ghost sm" disabled={!!busy} onClick={() => publish(a)}>{t('حدّث المنشور', 'Update')}</button>
                  <button className="btn btn-ghost sm" onClick={() => setMeta(meta?.id === post.id ? null : { id: post.id, status: post.status, category: post.category || '', at: localInput(post.published_at) })}>{t('التصنيف والجدولة', 'Category & schedule')}</button></>
                : <button className="btn btn-mint sm" disabled={!!busy} onClick={() => publish(a)}>{busy === a.key ? '…' : t('انشر في المدونة', 'Publish')}</button>}
              <button className="btn btn-ghost sm" onClick={() => setOpen(open === a.key ? '' : a.key)}>{open === a.key ? t('إخفاء', 'Hide') : t('اقرأ كاملاً', 'Read all')}</button>
              <button className="btn btn-ghost sm" onClick={() => navigator.clipboard.writeText(`${a.title}\n\n${a.caption}`)}>{t('انسخ', 'Copy')}</button>
            </div>
          </div>);
      })}
      <div className="bp-item bp-subs">
        <div className="bp-h"><b>{t('المشتركون في رسائل المدونة', 'Blog email subscribers')}</b><span className="badge">{liveSubs.length}</span></div>
        <p>{t('يظهر في أسفل مدونتك نموذج اشتراك بالبريد مع موافقة صريحة. لكل مشترك رابط خاص لإلغاء الاشتراك، ضعه في كل رسالة ترسلها له. ملف التصدير يضم المشتركين الحاليين فقط مع روابطهم.', 'Your blog shows an email sign-up form with explicit consent. Each subscriber has a personal unsubscribe link; put it in every email you send them. The export has current subscribers only, with their links.')}</p>
        {liveSubs.length > 0 && <div className="hx-acts"><button className="btn btn-ghost sm" onClick={exportSubs}>{t('صدّر القائمة (CSV)', 'Export list (CSV)')}</button></div>}
        {liveSubs.slice(0, 8).map((x) => <div key={x.id} className="bp-sub"><span dir="ltr">{x.email}</span><small className="muted">{new Date(x.created_at).toLocaleDateString()}</small><button className="btn btn-ghost sm" disabled={!!busy} onClick={() => removeSub(x.id)}>{busy === 's' + x.id ? '…' : t('احذف', 'Remove')}</button></div>)}
        {liveSubs.length > 8 && <small className="muted">{t(`و${liveSubs.length - 8} آخرون في ملف التصدير.`, `and ${liveSubs.length - 8} more in the export.`)}</small>}
        {subs.length > liveSubs.length && <small className="muted">{t(`${subs.length - liveSubs.length} ألغوا اشتراكهم، ولا يظهرون في التصدير.`, `${subs.length - liveSubs.length} unsubscribed and are left out of the export.`)}</small>}
      </div>
    </div>
  );
}
