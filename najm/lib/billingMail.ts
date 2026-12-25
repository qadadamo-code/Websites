import { PLANS, WA_ADDON } from './plans';

export type PayRow = { id: string; plan: string; amount_egp: number; method: string; status: string; created_at: string; reference?: string | null };
const SITE = 'https://najm.theplanetco.com';
const METHOD: Record<string, string> = { instapay: 'إنستاباي', vodafone: 'فودافون كاش', bank: 'تحويل بنكي', paddle: 'بطاقة أو PayPal' };
export const planName = (id: string) => (id === 'pack' ? 'حزمة نجوم' : id === 'domain' ? 'نطاق خاص' : id === 'wa' ? WA_ADDON.ar : 'باقة ' + (PLANS.find((p) => p.id === id)?.ar || id));
export const invoiceNo = (rows: PayRow[]) => 'NJ-' + rows[0].created_at.slice(0, 10).replace(/-/g, '') + '-' + rows[0].id.slice(0, 6).toUpperCase();
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const money = (n: number) => n.toLocaleString('en-US') + ' جنيه';
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' });

function shell(title: string, intro: string, rows: PayRow[], statusLine: string, cta: { label: string; href: string }, foot: string) {
  const total = rows.reduce((a, r) => a + r.amount_egp, 0);
  const lines = rows.map((r) => `<tr><td style="padding:12px 0;border-bottom:1px solid #ece8f5;font-size:15px;color:#1A0B3D">${esc(planName(r.plan))}<div style="font-size:12.5px;color:#6B6380;margin-top:3px">اشتراك 30 يوماً</div></td><td style="padding:12px 0;border-bottom:1px solid #ece8f5;font-size:15px;color:#1A0B3D;text-align:left;white-space:nowrap" dir="ltr">${money(r.amount_egp)}</td></tr>`).join('');
  return `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;background:#F7F5FB;font-family:Tahoma,Arial,sans-serif;color:#1A0B3D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F5FB;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;border:1px solid #ece8f5">
<tr><td style="padding:26px 28px 8px"><div style="font-size:22px;font-weight:bold;color:#1A0B3D" dir="ltr">Najm<span style="color:#FCBB00">.</span></div></td></tr>
<tr><td style="padding:8px 28px 4px"><h1 style="margin:0 0 10px;font-size:21px;line-height:1.5;color:#1A0B3D">${esc(title)}</h1><p style="margin:0;font-size:15px;line-height:1.9;color:#4a4360">${esc(intro)}</p></td></tr>
<tr><td style="padding:18px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13.5px;color:#6B6380">
<tr><td style="padding:3px 0">رقم الفاتورة</td><td style="padding:3px 0;text-align:left;color:#1A0B3D" dir="ltr">${invoiceNo(rows)}</td></tr>
<tr><td style="padding:3px 0">التاريخ</td><td style="padding:3px 0;text-align:left;color:#1A0B3D" dir="ltr">${day(rows[0].created_at)}</td></tr>
<tr><td style="padding:3px 0">طريقة الدفع</td><td style="padding:3px 0;text-align:left;color:#1A0B3D">${esc(METHOD[rows[0].method] || rows[0].method)}</td></tr>
<tr><td style="padding:3px 0">الحالة</td><td style="padding:3px 0;text-align:left;color:#1A0B3D">${esc(statusLine)}</td></tr></table></td></tr>
<tr><td style="padding:14px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lines}
<tr><td style="padding:14px 0 0;font-size:15px;font-weight:bold">الإجمالي</td><td style="padding:14px 0 0;font-size:20px;font-weight:bold;text-align:left;white-space:nowrap" dir="ltr">${money(total)}</td></tr></table></td></tr>
<tr><td style="padding:24px 28px 6px"><a href="${cta.href}" style="display:inline-block;background:#1A0B3D;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;padding:13px 26px;border-radius:12px">${esc(cta.label)}</a></td></tr>
<tr><td style="padding:14px 28px 26px;font-size:13px;line-height:1.9;color:#6B6380">${esc(foot)}</td></tr>
</table>
<div style="max-width:560px;font-size:12px;color:#8a83a0;padding:14px 8px;line-height:1.8">نجم، من بلانت كرييتيف ماركتينج. <a href="${SITE}" style="color:#8a83a0">najm.theplanetco.com</a></div>
</td></tr></table></body></html>`;
}

export function receivedMail(name: string, rows: PayRow[]) {
  const total = rows.reduce((a, r) => a + r.amount_egp, 0); const items = rows.map((r) => planName(r.plan)).join(' و');
  const hi = name ? `مرحباً ${name}، ` : '';
  return {
    subject: `استلمنا إيصالك، فاتورة ${invoiceNo(rows)}`,
    html: shell('استلمنا إيصال الدفع', `${hi}وصلنا إيصال تحويلك مقابل ${items}. نراجع التحويل ونفعّل اشتراكك خلال ساعة في أوقات العمل، وسيصلك تأكيد فور التفعيل.`, rows, 'قيد المراجعة', { label: 'متابعة حالة الدفعة', href: SITE + '/account?tab=payments' }, 'إن كان في الطلب خطأ، رُدّ على هذه الرسالة أو تواصل مع الدعم من داخل حسابك.'),
    text: `${hi}استلمنا إيصال تحويلك مقابل ${items}. الإجمالي ${money(total)}. رقم الفاتورة ${invoiceNo(rows)}. الحالة: قيد المراجعة. ${SITE}/account?tab=payments`,
    wa: `نجم: استلمنا إيصال تحويلك مقابل ${items} (${money(total)}). رقم الفاتورة ${invoiceNo(rows)}. نراجع التحويل ونفعّل اشتراكك خلال ساعة في أوقات العمل.`,
  };
}
export function reviewedMail(name: string, rows: PayRow[], approved: boolean) {
  const total = rows.reduce((a, r) => a + r.amount_egp, 0); const items = rows.map((r) => planName(r.plan)).join(' و');
  const hi = name ? `مرحباً ${name}، ` : '';
  if (approved) return {
    subject: `تم تفعيل اشتراكك في نجم، فاتورة ${invoiceNo(rows)}`,
    html: shell('تم تفعيل اشتراكك', `${hi}تأكدنا من تحويلك وفعّلنا ${items}. اشتراكك سارٍ لمدة 30 يوماً من اليوم، ورصيدك الجديد ظاهر في حسابك.`, rows, 'مدفوعة ومفعّلة', { label: 'افتح مشاريعي', href: SITE + '/dashboard' }, 'هذه الرسالة إيصال دفعك. احتفظ بها للرجوع إليها.'),
    text: `${hi}تم تفعيل ${items}. الإجمالي ${money(total)}. رقم الفاتورة ${invoiceNo(rows)}. ${SITE}/dashboard`,
    wa: `نجم: تم تفعيل ${items}. اشتراكك سارٍ لمدة 30 يوماً، ورصيدك الجديد في حسابك. رقم الفاتورة ${invoiceNo(rows)}. ${SITE}/dashboard`,
  };
  return {
    subject: `تعذّر تأكيد تحويلك، فاتورة ${invoiceNo(rows)}`,
    html: shell('تعذّر تأكيد التحويل', `${hi}راجعنا الإيصال المرفوع مقابل ${items} ولم نجد التحويل في حسابنا، فلم يُفعَّل الاشتراك. إن كنت قد حوّلت المبلغ، أرسل لنا إيصالاً أوضح أو رقم العملية.`, rows, 'لم تُؤكَّد', { label: 'إعادة إرسال الإيصال', href: SITE + '/billing' }, 'لم يُخصم منك شيء من طرفنا. للمساعدة، رُدّ على هذه الرسالة أو تواصل مع الدعم من داخل حسابك.'),
    text: `${hi}لم نتمكن من تأكيد تحويلك مقابل ${items}. رقم الفاتورة ${invoiceNo(rows)}. ${SITE}/billing`,
    wa: `نجم: لم نتمكن من تأكيد تحويلك مقابل ${items}، فلم يُفعَّل الاشتراك. أرسل إيصالاً أوضح أو رقم العملية من ${SITE}/billing`,
  };
}
