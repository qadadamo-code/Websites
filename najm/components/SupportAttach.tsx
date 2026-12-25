'use client';
import { SUPABASE_URL } from '@/lib/env';
import { useUI } from './providers';

// Our own public uploads bucket. Anything else in the attachment column (it is free text a customer
// could fill) is shown as plain text, never as a link or an image.
const OWN = SUPABASE_URL.replace(/\/$/, '') + '/storage/v1/object/public/najm-uploads/';
const IMG = /\.(png|jpe?g|webp|gif|avif|bmp)$/i;

export function attachName(url: string) {
  const last = decodeURIComponent(url.split('?')[0].split('/').pop() || 'file');
  return last.replace(/^\d+-[0-9a-f]{16}-/, ''); // strip the time and random prefix added by /api/upload-url
}

/** Shows one support attachment: a thumbnail for images, a file chip for other files. */
export function SupportAttach({ url }: { url: string | null | undefined }) {
  const { t } = useUI();
  if (!url) return null;
  if (!url.startsWith(OWN)) return <small className="muted" dir="ltr" style={{ wordBreak: 'break-all' }}>{t('مرفق خارجي غير موثوق:', 'Untrusted external attachment:')} {url.slice(0, 80)}</small>;
  const name = attachName(url);
  if (IMG.test(name)) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" style={{ display: 'block', margin: '4px 0' }}>
        <img src={url} alt={name} style={{ maxWidth: 220, maxHeight: 180, borderRadius: 10, display: 'block', objectFit: 'cover' }} />
      </a>
    );
  }
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" download style={{ display: 'inline-flex', alignItems: 'center', gap: 6, margin: '4px 0', padding: '6px 10px', borderRadius: 10, border: '1px solid currentColor', color: 'inherit', textDecoration: 'none', fontSize: 13, maxWidth: 240 }}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21.4 11.1l-9.2 9.2a6 6 0 01-8.5-8.5l9.2-9.2a4 4 0 015.7 5.7l-9.2 9.2a2 2 0 01-2.8-2.8l8.5-8.5" /></svg>
      <span dir="ltr" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
    </a>
  );
}
