import nodemailer, { type Transporter } from 'nodemailer';

// Outgoing mail through the company mailbox (SMTP). Env: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM (optional).
export const mailReady = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
let tx: Transporter | null = null;
export async function sendMail(to: string, subject: string, html: string, text: string) {
  if (!mailReady()) return { ok: false, error: 'MAIL_NOT_CONFIGURED' };
  const port = Number(process.env.SMTP_PORT || 465);
  tx = tx || nodemailer.createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465, auth: { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS! } });
  try {
    await tx.sendMail({ from: process.env.MAIL_FROM || `"Najm" <${process.env.SMTP_USER}>`, to, subject, html, text });
    return { ok: true };
  } catch (e) { console.error('mail', (e as Error).message); return { ok: false, error: 'MAIL_FAILED' }; }
}
