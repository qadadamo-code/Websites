// Real-browser check of the published-site runtime (public/najm-runtime.js): the product catalogue helpers and the
// fallback that saves a contact form the page did not report itself. Nothing leaves the machine: every request the
// runtime makes is answered locally and recorded. Run: npm run test:browser
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
type Req = { url(): string; postData(): string | null; method(): string };
type Route = { request(): Req; fulfill(o: { status: number; contentType?: string; body: string; headers?: Record<string, string> }): Promise<void> };
type Page = {
  route(glob: string, h: (r: Route) => unknown): Promise<void>; goto(u: string): Promise<unknown>;
  evaluate<T>(fn: () => T): Promise<T>; waitForSelector(s: string): Promise<unknown>; waitForTimeout(ms: number): Promise<void>;
  fill(s: string, v: string): Promise<void>; click(s: string): Promise<void>; close(): Promise<void>;
};
const { chromium } = require('playwright') as { chromium: { launch(): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }> } };
const rt = readFileSync(join(__dirname, '../../public/najm-runtime.js'), 'utf8').replace(/<\/script>/g, '<\\/script>');
type Najm = { catalog: { list(): unknown[]; price(n: string, o?: string): number | null }; pay: { checkout(i: unknown[]): Promise<unknown> }; track(t: string, d: unknown): void };
declare const najm: Najm;

async function open(browser: { newPage(): Promise<Page> }, body: string, kind = 'website', reviews = '{}') {
  const page = await browser.newPage(); const sent: { url: string; body: Record<string, unknown> }[] = [];
  const html = `<!doctype html><html lang="ar" dir="rtl"><body>${body}<script data-slug="demo" data-kind="${kind}" data-cod="1" data-pay="0" data-chat="0">${rt}</script></body></html>`;
  await page.route('**/*', (r) => {
    const u = r.request().url();
    if (u === 'http://x.test/') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (u.includes('/api/reviews?')) return r.fulfill({ status: 200, contentType: 'application/json', body: reviews });
    let b: Record<string, unknown> = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch { /* not json */ }
    sent.push({ url: u.replace('http://x.test', ''), body: b });
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.goto('http://x.test/');
  return { page, sent: () => sent, events: () => sent.filter((s) => s.url === '/api/track' && s.body.type !== 'visit').map((s) => s.body as { type: string; data: Record<string, unknown> }) };
}
const FORM = (extra = '') => `<form id="f" onsubmit="event.preventDefault();${extra}"><h3>تواصل معنا</h3><input name="name"><input name="phone"><input type="hidden" name="h" value="x"><textarea name="msg"></textarea><button id="go">إرسال</button></form>`;

(async () => {
  const browser = await chromium.launch();
  try {
    // 1. catalogue helpers and the price correction before the checkout sheet
    let t = await open(browser, `<script type="application/json" id="najm-catalog">[{"key":"عباية سوداء","name":"عباية سوداء","price":950,"options":[{"label":"XL","price":990},{"label":"M"}],"active":true}]</script>`, 'store');
    const c = await t.page.evaluate(() => ({ n: najm.catalog.list().length, base: najm.catalog.price('عباية  سوداء'), xl: najm.catalog.price('عباية سوداء', 'xl'), m: najm.catalog.price('عباية سوداء', 'M'), none: najm.catalog.price('شنطة') }));
    assert.deepEqual(c, { n: 1, base: 950, xl: 990, m: 950, none: null });
    await t.page.evaluate(() => { najm.pay.checkout([{ name: 'عباية سوداء', price: 1, qty: 1, variant: 'XL' }]).catch(() => {}); });
    await t.page.waitForSelector('.nj-pay');
    assert.match(await t.page.evaluate(() => document.querySelector('.nj-pay')!.textContent || ''), /990/, 'the sheet shows the catalogue price, not the one the cart sent');
    await t.page.close();

    // 2. a form the page handles silently is saved once, without the password or hidden field
    t = await open(browser, FORM());
    await t.page.fill('[name=name]', 'سارة'); await t.page.fill('[name=phone]', '01000000000'); await t.page.fill('[name=msg]', 'أريد عرض سعر');
    await t.page.click('#go'); await t.page.waitForTimeout(2200);
    let ev = t.events();
    assert.equal(ev.length, 1, 'one saved message'); assert.equal(ev[0].type, 'contact');
    assert.equal(ev[0].data.name, 'سارة'); assert.equal(ev[0].data.msg, 'أريد عرض سعر'); assert.equal(ev[0].data.auto, true);
    assert.ok(!('h' in ev[0].data), 'no hidden field');
    await t.page.close();

    // 3. a form the page reports itself is not saved twice
    t = await open(browser, FORM(`najm.track('booking',{name:'x'})`));
    await t.page.fill('[name=name]', 'علي'); await t.page.fill('[name=phone]', '0100'); await t.page.click('#go'); await t.page.waitForTimeout(2200);
    ev = t.events(); assert.equal(ev.length, 1); assert.equal(ev[0].type, 'booking'); assert.ok(!ev[0].data.auto);
    await t.page.close();

    // a sign-in form is never copied
    t = await open(browser, `<form id="f" onsubmit="event.preventDefault()"><input name="email"><input name="x"><input type="password" name="pw"><button id="go">دخول</button></form>`);
    await t.page.fill('[name=email]', 'a@b.c'); await t.page.fill('[name=x]', 'y'); await t.page.fill('[name=pw]', 'secret'); await t.page.click('#go'); await t.page.waitForTimeout(2000);
    assert.equal(t.events().length, 0); await t.page.close();

    // 4. a search box, a one-field form and a system's screens are left alone
    t = await open(browser, `<form id="f" role="search" onsubmit="event.preventDefault()"><input name="q"><input name="z"><button id="go">بحث</button></form>`);
    await t.page.fill('[name=q]', 'a'); await t.page.fill('[name=z]', 'b'); await t.page.click('#go'); await t.page.waitForTimeout(2000);
    assert.equal(t.events().length, 0); await t.page.close();
    t = await open(browser, FORM(), 'system');
    await t.page.evaluate(() => { document.getElementById('nj-pin')?.remove(); const f = document.getElementById('f') as HTMLFormElement; (f.elements.namedItem('name') as HTMLInputElement).value = 'a'; (f.elements.namedItem('phone') as HTMLInputElement).value = 'b'; f.requestSubmit(); });
    await t.page.waitForTimeout(2000);
    assert.equal(t.events().length, 0, 'records typed inside a system are never copied'); await t.page.close();

    // 5. reviews: approved ones and the average are painted as text, and a new review goes to /api/reviews only
    const RV = JSON.stringify({ reviews: [{ key: 'عباية سوداء', product: 'عباية سوداء', name: '<b>منى</b>', rating: 5, body: 'خامة ممتازة', verified: true, at: '2026-12-20' }], summary: { 'عباية سوداء': { count: 1, avg: 5 } } });
    t = await open(browser, `<span id="r1" data-najm-rating="عباية  سوداء"></span><span id="r2" data-najm-rating="شنطة">x</span><div id="box" data-najm-reviews="عباية سوداء"></div>`, 'store', RV);
    await t.page.waitForSelector('#box .nj-rv form');
    const rv = await t.page.evaluate(() => ({ mark: document.getElementById('r1')!.textContent, none: (document.getElementById('r2') as HTMLElement).hidden, text: document.getElementById('box')!.textContent || '', bold: document.querySelectorAll('#box b').length }));
    assert.match(rv.mark || '', /^5 ★ \(1\)$/); assert.equal(rv.none, true, 'no rating shown for a product without reviews');
    assert.match(rv.text, /خامة ممتازة/); assert.match(rv.text, /<b>منى<\/b>/, 'a name is shown as text'); assert.equal(rv.bold, 0, 'markup in a review is never rendered');
    await t.page.fill('#box input', 'هدى'); await t.page.fill('#box textarea', 'وصلت سريعاً'); await t.page.click('#box button');
    await t.page.waitForTimeout(2200);
    const posted = t.sent().filter((x) => x.url === '/api/reviews');
    assert.equal(posted.length, 1); assert.equal(posted[0].body.product, 'عباية سوداء'); assert.equal(posted[0].body.name, 'هدى'); assert.equal(posted[0].body.rating, 5); assert.equal(posted[0].body.slug, 'demo');
    assert.equal(t.events().length, 0, 'the review form is not copied as a contact message');
    assert.match(await t.page.evaluate(() => document.querySelector('#box [role=status]')!.textContent || ''), /بعد مراجعة المتجر/);
    await t.page.close();

    // 6. site chat: the visitor's key travels with each message, the team's answer arrives without a reload, and the conversation returns after one
    const chat = await browser.newPage(); const posts: Record<string, unknown>[] = []; const gets: string[] = [];
    const chatHtml = `<!doctype html><html lang="ar" dir="rtl"><body><script data-slug="demo" data-kind="website" data-cod="0" data-pay="0" data-chat="1" data-name="متجر">${rt}</script></body></html>`;
    await chat.route('**/*', (r) => {
      const u = r.request().url();
      if (u === 'http://x.test/') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: chatHtml });
      if (u.includes('/api/agent/demo') && r.request().method() === 'POST') {
        posts.push(JSON.parse(r.request().postData() || '{}'));
        return posts.length === 1 ? r.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: 'التوصيل 50' })
          : r.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: '', headers: { 'x-najm-mode': 'human' } });
      }
      if (u.includes('/api/agent/demo?')) {
        gets.push(u.split('?')[1]);
        if (u.includes('after=-1')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ mode: 'human', msgs: [{ id: 5, body: 'السعر؟', by: 'customer' }, { id: 6, body: 'التوصيل 50', by: 'ai' }, { id: 9, body: '<i>معك أحمد</i>', by: 'agent' }] }) });
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ mode: 'human', msgs: posts.length >= 2 ? [{ id: 9, body: '<i>معك أحمد</i>', by: 'agent' }] : [] }) });
      }
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await chat.goto('http://x.test/');
    await chat.click('.nj-fab'); await chat.fill('.nj-in input', 'السعر؟'); await chat.click('.nj-in button[type=submit], .nj-in button:last-of-type'); await chat.waitForTimeout(600);
    assert.match(String(posts[0].vid), /^[A-Za-z0-9_-]{24}$/, 'a new visitor gets a random key');
    assert.equal(gets.length, 0, 'a new visitor has nothing to restore');
    await chat.fill('.nj-in input', 'أريد موظفاً'); await chat.click('.nj-in button[type=submit], .nj-in button:last-of-type'); await chat.waitForTimeout(600);
    assert.equal(posts[1].vid, posts[0].vid, 'the same key on every message');
    let bubbles = await chat.evaluate(() => Array.from(document.querySelectorAll('.nj-m')).map((x) => x.textContent || ''));
    assert.ok(bubbles.some((x) => /سيرد عليك أحد أفراد الفريق/.test(x)), 'the visitor is told a person will answer');
    assert.ok(!bubbles.includes('…'), 'no empty automatic answer is left on screen');
    await chat.waitForTimeout(6600);
    bubbles = await chat.evaluate(() => Array.from(document.querySelectorAll('.nj-m')).map((x) => x.textContent || ''));
    assert.ok(bubbles.includes('<i>معك أحمد</i>'), 'the team answer arrives as plain text');
    assert.equal(await chat.evaluate(() => document.querySelectorAll('.nj-m i').length), 0, 'markup in an answer is never rendered');
    await chat.goto('http://x.test/'); await chat.click('.nj-fab'); await chat.waitForTimeout(600);
    bubbles = await chat.evaluate(() => Array.from(document.querySelectorAll('.nj-m')).map((x) => x.textContent || ''));
    assert.deepEqual(bubbles, ['السعر؟', 'التوصيل 50', '<i>معك أحمد</i>'], 'the conversation returns after a reload');
    assert.ok(gets.some((g) => g.includes('after=-1') && g.includes('vid=' + posts[0].vid)), 'restored with the same key');
    await chat.close();
    console.log('Runtime browser cases passed (catalogue, form fallback, reviews, site chat)');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
