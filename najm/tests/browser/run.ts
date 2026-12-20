// Real-browser check of the site test itself. It opens fixture pages in Chromium at six widths, runs the same
// probe the product runs in the owner's browser (lib/probe.ts), and asserts that sound pages pass and that a page
// with planted faults is caught. Screenshots are written to tests/browser/out for a person to look at.
// Run: npm run test:browser (needs Playwright with Chromium).
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { PROBE_TAG } from '../../lib/probe';
import { mergeReport, type BrowserRun, type CheckItem } from '../../lib/sitecheck';

const require = createRequire(import.meta.url);
// Playwright is not a dependency of the app (it is installed only where this check runs), so its types are described here.
type Route = { fulfill(o: { status: number; contentType: string; body: string }): Promise<void> };
type Page = {
  exposeFunction(name: string, fn: (r: Report) => void): Promise<void>;
  route(glob: string, h: (r: Route) => unknown): Promise<void>;
  setContent(html: string, o: { waitUntil: 'load' }): Promise<void>;
  evaluate<T>(fn: () => T): Promise<T>;
  screenshot(o: { path: string }): Promise<unknown>;
  close(): Promise<void>;
};
type Browser = { newPage(o: { viewport: { width: number; height: number }; deviceScaleFactor: number }): Promise<Page>; close(): Promise<void> };
const { chromium } = require('playwright') as { chromium: { launch(): Promise<Browser> } };

const WIDTHS = [280, 375, 768, 1024, 1440, 2560];
const dir = join(process.cwd(), 'tests/browser');
const out = join(dir, 'out');
mkdirSync(out, { recursive: true });
const fixture = (name: string) => readFileSync(join(dir, 'fixtures', name), 'utf8');

type Report = { width: number; ms: number; clicks: number; forms: number; items: CheckItem[] };

async function probe(browser: Browser, name: string, html: string, width: number): Promise<{ report: Report; overflow: boolean }> {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
  let done: (r: Report) => void = () => {};
  const got = new Promise<Report>((res) => { done = res; });
  await page.exposeFunction('__najmReport', (r: Report) => done(r));
  await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await page.setContent(html.replace(/<head>/i, '<head>' + PROBE_TAG), { waitUntil: 'load' });
  // the probe waits before it measures, so this listener is in place before its report is posted
  await page.evaluate(() => {
    window.addEventListener('message', (e) => {
      const d = e.data as { najmProbe?: number } | null;
      if (d && d.najmProbe) (window as unknown as { __najmReport: (x: unknown) => void }).__najmReport(d);
    });
  });
  const report = await Promise.race([got, new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`probe gave no report: ${name} @${width}`)), 45_000))]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 4);
  await page.screenshot({ path: join(out, `${name.replace('.html', '')}-${width}.png`) });
  await page.close();
  return { report, overflow };
}

async function main() {
  const browser = await chromium.launch();
  const summary: string[] = [];
  try {
    for (const name of ['good-site.html', 'good-system.html']) {
      const html = fixture(name);
      const runs: BrowserRun[] = [];
      for (const w of WIDTHS) {
        const { report, overflow } = await probe(browser, name, html, w);
        const critical = report.items.filter((i) => i.level === 'critical');
        assert.equal(critical.length, 0, `${name} @${w}: unexpected critical ${critical.map((i) => i.id + ' ' + (i.sample || '')).join('; ')}`);
        assert.equal(overflow, false, `${name} @${w}: the page scrolls sideways`);
        assert.ok(!report.items.some((i) => ['deadclick', 'formdead', 'formerror', 'deadlink', 'rtl', 'img', 'overflow'].includes(i.id)), `${name} @${w}: ${report.items.map((i) => i.id).join(',')}`);
        assert.ok(report.clicks >= 3, `${name} @${w}: the probe pressed ${report.clicks} controls`);
        assert.equal(report.forms, 1, `${name} @${w}: the form was tried`);
        runs.push(report);
      }
      const merged = mergeReport(html, runs);
      assert.equal(merged.critical, 0, `${name}: merged report has critical items`);
      summary.push(`${name}: clean at ${WIDTHS.join(', ')} (notes: ${merged.items.map((i) => i.id + (i.where ? '@' + i.where : '') + (i.sample ? ' [' + i.sample + ']' : '')).join(', ') || 'none'})`);
    }

    const bad = fixture('broken-site.html');
    for (const w of [375, 1440]) {
      const { report, overflow } = await probe(browser, 'broken-site.html', bad, w);
      const ids = new Set(report.items.map((i) => i.id));
      const level = (id: string) => report.items.find((i) => i.id === id)?.level;
      assert.ok(ids.has('jserror'), `broken @${w}: the load error was missed (${[...ids].join(',')})`);
      assert.equal(level('jserror'), 'critical');
      assert.ok(ids.has('deadclick'), `broken @${w}: dead buttons were missed`);
      assert.equal(level('deadclick'), 'critical', 'four dead buttons are a critical finding');
      assert.ok(ids.has('formdead'), `broken @${w}: the dead form was missed`);
      assert.ok(ids.has('deadlink'), `broken @${w}: the link to a missing section was missed`);
      assert.ok(ids.has('rtl'), `broken @${w}: the wrong direction was missed`);
      if (w === 375) { assert.equal(overflow, true); assert.ok(ids.has('overflow'), 'broken @375: sideways scroll was missed'); }
      summary.push(`broken-site.html @${w}: caught ${[...ids].join(', ')}`);
    }
  } finally {
    await browser.close();
  }
  console.log(summary.join('\n'));
  console.log('Browser probe cases passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
