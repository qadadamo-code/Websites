import nodemailer, { type Transporter } from 'nodemailer';

// Outgoing mail through the company mailbox (SMTP). Env: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM (optional).
export const mailReady = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
let tx: Transporter | null = null;
export async function sendMail(to: string, subject: string, html: string, text: string) {
  if (!mailReady()) return { ok: false, error: 'MAIL_NOT_CONFIGURED' };
  const port = Number(process.env.SMTP_PORT || 465);
  try {
    // Short timeouts so a wrong host or password never stalls a request or the nightly job.
    tx = tx || nodemailer.createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465, auth: { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS! }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000 });
    await tx.sendMail({ from: process.env.MAIL_FROM || `"Najm" <${process.env.SMTP_USER}>`, to, subject, html, text });
    return { ok: true };
  } catch (e) { console.error('mail', (e as Error).message); return { ok: false, error: 'MAIL_FAILED' }; }
}

// Internal alert to the owner mailbox (new signup, receipt, card payment). Env ADMIN_EMAIL, default info@theplanetco.com.
export const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'info@theplanetco.com';
const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
export async function adminMail(title: string, rows: [string, string][]) {
  const text = title + '\n\n' + rows.map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\nhttps://najm.theplanetco.com/admin';
  const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:15px;color:#1A0B3D"><h2 style="margin:0 0 12px;font-size:18px">${esc(title)}</h2><table style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:6px 0 6px 18px;color:#6b6385">${esc(k)}</td><td style="padding:6px 0"><b>${esc(v)}</b></td></tr>`).join('')}</table><p style="margin-top:16px"><a href="https://najm.theplanetco.com/admin">لوحة الإدارة</a></p></div>`;
  return sendMail(ADMIN_EMAIL, 'نجم: ' + title, html, text);
}
