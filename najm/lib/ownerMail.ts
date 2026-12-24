import { planName } from './billingMail';

// Emails to site owners: nightly and weekly reports, low balance, plan expiry. Same look as the billing emails.
const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://najm.theplanetco.com';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' });
type Mail = { subject: string; html: string; text: string };

function shell(title: string, titleEn: string, bodyHtml: string, cta: { label: string; labelEn: string; href: string }, foot: string, footEn: string) {
  return `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;background:#F7F5FB;font-family:Tahoma,Arial,sans-serif;color:#1A0B3D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F5FB;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;border:1px solid #ece8f5">
<tr><td style="padding:26px 28px 8px"><div style="font-size:22px;font-weight:bold;color:#1A0B3D" dir="ltr">Najm<span style="color:#FCBB00">.</span></div></td></tr>
<tr><td style="padding:8px 28px 4px"><h1 style="margin:0;font-size:21px;line-height:1.5;color:#1A0B3D">${esc(title)}</h1><div style="margin:2px 0 12px;font-size:13px;color:#8a83a0" dir="ltr">${esc(titleEn)}</div>${bodyHtml}</td></tr>
<tr><td style="padding:22px 28px 6px"><a href="${cta.href}" style="display:inline-block;background:#1A0B3D;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;padding:13px 26px;border-radius:12px">${esc(cta.label)} <span style="font-weight:normal;color:#cfc8e6">· ${esc(cta.labelEn)}</span></a></td></tr>
<tr><td style="padding:14px 28px 26px;font-size:13px;line-height:1.9;color:#6B6380">${esc(foot)}<div dir="ltr" style="color:#8a83a0">${esc(footEn)}</div></td></tr>
</table>
<div style="max-width:560px;font-size:12px;color:#8a83a0;padding:14px 8px;line-height:1.8">نجم، من بلانت كرييتيف ماركتينج. <a href="${SITE}" style="color:#8a83a0">najm.theplanetco.com</a></div>
</td></tr></table></body></html>`;
}
const para = (s: string) => `<p style="margin:0 0 10px;font-size:15px;line-height:1.9;color:#4a4360">${esc(s)}</p>`;

export function reportMail(project: string, projectId: string, period: 'day' | 'week', body: string, name?: string | null): Mail {
  const title = period === 'week' ? `تقرير الأسبوع: ${project}` : `تقرير الليلة: ${project}`;
  const titleEn = period === 'week' ? `Weekly report: ${project}` : `Nightly report: ${project}`;
  const hi = name ? `مرحباً ${name}،` : 'مرحباً،';
  const lines = body.split(/\n+/).map((l) => l.trim()).filter(Boolean).slice(0, 40);
  const html = shell(title, titleEn, para(hi) + `<div style="background:#F7F5FB;border-radius:14px;padding:14px 16px;margin-top:6px">${lines.map((l) => `<p style="margin:0 0 6px;font-size:14.5px;line-height:1.9;color:#1A0B3D" dir="auto">${esc(l)}</p>`).join('')}</div>`,
    { label: 'افتح لوحة نشاطك', labelEn: 'Open your dashboard', href: `${SITE}/p/${projectId}` },
    'يصلك هذا التقرير لأن التقرير التلقائي مفعّل لهذا المشروع. تستطيع إيقاف إرساله بالبريد من تبويب الربط في لوحة نشاطك.',
    'You get this because automatic reports are on for this project. Turn off email reports from the Integrations tab.');
  return { subject: `نجم: ${title}`, html, text: `${hi}\n\n${body}\n\n${SITE}/p/${projectId}` };
}

export function lowStarsMail(credits: number, name?: string | null): Mail {
  const hi = name ? `مرحباً ${name}،` : 'مرحباً،';
  const msg = `رصيدك في نجم انخفض إلى ${credits.toLocaleString('en-US')} نجمة. عند نفاد الرصيد تتوقف التعديلات والمحادثة الذكية في مواقعك المنشورة حتى تشحن رصيداً جديداً.`;
  const html = shell('رصيدك من النجوم منخفض', 'Your star balance is low', para(hi) + para(msg) + `<p style="margin:0;font-size:13px;color:#8a83a0" dir="ltr">Your Najm balance is down to ${credits} stars. Top up to keep edits and the site assistant running.</p>`,
    { label: 'اشحن رصيدك', labelEn: 'Top up', href: `${SITE}/billing` },
    'نرسل هذا التنبيه مرة واحدة كلما نزل رصيدك عن 300 نجمة.', 'We send this once each time your balance drops below 300 stars.');
  return { subject: 'نجم: رصيدك من النجوم منخفض', html, text: `${hi}\n${msg}\n${SITE}/billing` };
}

export function expiryMail(plan: string, expiresAt: string, name?: string | null): Mail {
  const hi = name ? `مرحباً ${name}،` : 'مرحباً،';
  const msg = `تنتهي ${planName(plan)} في ${day(expiresAt)}. جدّدها قبل هذا التاريخ لتبقى مواقعك منشورة ومزاياك فعّالة دون انقطاع.`;
  const html = shell('باقتك تنتهي خلال أيام', 'Your plan ends in a few days', para(hi) + para(msg) + `<p style="margin:0;font-size:13px;color:#8a83a0" dir="ltr">Your Najm plan ends on ${day(expiresAt)}. Renew to keep your sites live.</p>`,
    { label: 'جدّد الباقة', labelEn: 'Renew', href: `${SITE}/billing` },
    'إن كنت قد جدّدت بالفعل، تجاهل هذه الرسالة.', 'If you already renewed, please ignore this email.');
  return { subject: 'نجم: باقتك تنتهي خلال أيام', html, text: `${hi}\n${msg}\n${SITE}/billing` };
}

/** A customer has waited for the team longer than the owner allows (conversations service). */
export function lateConvMail(project: string, projectId: string, contact: string, mins: number, last: string): Mail {
  const who = contact || 'عميل';
  const title = `محادثة تنتظر رداً: ${project}`;
  const msg = `${who} ينتظر رد الفريق منذ ${mins} دقيقة.`;
  const html = shell(title, `A conversation is waiting: ${project}`, para(msg) + (last ? `<div style="background:#F7F5FB;border-radius:14px;padding:12px 16px;margin-top:6px"><p style="margin:0;font-size:14.5px;line-height:1.9;color:#1A0B3D" dir="auto">${esc(last)}</p></div>` : ''),
    { label: 'افتح المحادثات', labelEn: 'Open conversations', href: `${SITE}/p/${projectId}?tab=inbox` },
    'يصلك هذا التنبيه لأن تنبيه التأخر مفعّل في إعدادات المحادثات لهذا المشروع. يصل مرة واحدة لكل انتظار.',
    'You get this because the late-answer alert is on in this project’s conversation settings. It is sent once per wait.');
  return { subject: `نجم: ${title}`, html, text: `${msg}\n\n${last}\n\n${SITE}/p/${projectId}?tab=inbox` };
}
