// Real browser regression for the private review bar. Every request is intercepted by a local fixture.
// No real guest, review token, callback or project data is used.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { reviewBar } from '../../lib/reviewBar';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const body = '<main><h1>عنوان الاختبار</h1><section style="height:360px"><h2>تفاصيل المنتج</h2><p>وصف تجريبي</p></section></main>';
const html = '<!doctype html><html lang="ar" dir="rtl"><body>' + body + reviewBar('a'.repeat(64)) + '</body></html>';

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const notes: Record<string, unknown>[] = [];
  const requests: Record<string, unknown>[] = [];
  let revoked = false;
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await page.route('**/*', async (route: any) => {
      const u = route.request().url();
      if (u === 'http://review.test/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
      if (u.endsWith('/najm_review_thread')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(revoked ? null : { notes, decision: notes.filter(n => n.kind !== 'note').at(-1) || null }) });
      if (u.endsWith('/najm_review_note')) {
        const req = JSON.parse(route.request().postData() || '{}'); requests.push(req);
        notes.push({ id: notes.length + 1, name: req.p_name, body: req.p_body, kind: req.p_kind, anchor: req.p_anchor, x: req.p_x, y: req.p_y });
        return route.fulfill({status: 200, contentType: 'application/json', body: '{"ok":true}'});
      }
      return route.fulfill({ status: 404, body: '' });
    });
    await page.goto('http://review.test/');
    const group = page.getByRole('toolbar', { name: 'أدوات مراجعة التصميم' });
    await group.waitFor();
    const tree = await group.ariaSnapshot();
    for (const key of ['علّق على جزء', 'ملاحظة عامة', 'التعليقات', 'موافقة', 'اطلب تعديلات']) assert.ok(tree.includes(key), key + ' is exposed to accessibility tools');
    const general = group.getByRole('button', { name: 'ملاحظة عامة' });
    await general.focus(); await page.keyboard.press('Enter');
    const dlg = page.getByRole('dialog', { name: 'ملاحظتك على التصميم' });
    await dlg.waitFor();
    assert.equal(await dlg.getByRole('textbox', { name: 'اسمك (اختياري)' }).count(), 1);
    const msg = dlg.getByRole('textbox', { name: 'ملاحظتك على التصميم' });
    assert.ok(await msg.evaluate((e: Element) => e.getRootNode() instanceof ShadowRoot && (e.getRootNode() as ShadowRoot).activeElement === e), 'focus reaches the comment field');
    await page.keyboard.press('Escape');
    await dlg.waitFor({ state: 'hidden' });
    assert.ok(await general.evaluate((e: Element) => (e.getRootNode() as ShadowRoot).activeElement === e), 'focus restores to trigger');
    // Pin a comment without a pointer: the native select and action are both keyboard-accessible.
    const pin = group.getByRole('button', { name: 'علّق على جزء' });
    await pin.focus(); await page.keyboard.press('Enter');
    const select = page.getByRole('combobox', { name: 'اختر القسم الذي تريد التعليق عليه' });
    await select.waitFor();
    assert.ok(await select.getByRole('option').count() > 0);
    await select.selectOption({ label: 'قسم: تفاصيل المنتج' });
    const anchor = page.getByRole('button', { name: 'علّق على القسم' });
    await anchor.focus(); await page.keyboard.press('Enter');
    const anchored = page.getByRole('dialog', { name: 'تعليقك على هذا الجزء' });
    await anchored.waitFor();
    await anchored.getByRole('textbox', { name: 'اسمك (اختياري)' }).fill('مراجع اختبار');
    await anchored.getByRole('textbox', { name: 'تعليقك على هذا الجزء' }).fill('تعليق على قسم');
    await anchored.getByRole('button', { name: 'إرسال' }).focus(); await page.keyboard.press('Enter');
    await page.waitForFunction(() => !!document.querySelector('najm-review')?.shadowRoot?.textContent?.includes('وصل تعليقك'));
    await anchored.waitFor({ state: 'hidden' });
    assert.equal(requests.length, 1); assert.equal(requests[0].p_anchor,'قسم: تفاصيل المنتج');
    assert.equal(typeof requests[0].p_y, 'number');
    const listButton = group.getByRole('button', { name: /التعليقات/ });
    await listButton.focus(); await page.keyboard.press('Enter');
    const list = page.getByRole('dialog', { name: 'التعليقات' });
    await list.waitFor();
    assert.ok((await list.ariaSnapshot()).includes('تعليق على قسم'));
    assert.equal(await list.getByRole('button', { name: 'اذهب إلى موضعه في الصفحة' }).count(), 1);
    await page.keyboard.press('Escape'); await list.waitFor({ state: 'hidden' });
    const approve = group.getByRole('button', { name: 'موافقة' });
    await approve.focus(); await page.keyboard.press('Enter');
    const decision = page.getByRole('dialog', {name:'الموافقة على التصميم'});
    await decision.waitFor();
    await decision.getByRole('button', { name: 'أوافق على التصميم' }).focus(); await page.keyboard.press('Enter');
    await decision.waitFor({ state: 'hidden' });
    assert.equal(requests[1].p_kind, 'approve');
    assert.ok((await group.ariaSnapshot()).includes('تمت الموافقة'));
    revoked = true;
    // Simulate a reload after owner revocation (the server's thread RPC returns null).
    await page.reload();
    await page.getByText('انتهت صلاحية رابط المراجعة').waitFor();
    assert.equal(await page.getByRole('heading', {name:'عنوان الاختبار'}).count(), 0);
    console.log('Private review browser regression passed (keyboard pins, semantic dialogs, two-way notes/state, revocation).');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
