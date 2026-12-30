// Three gaps closed on 30 Dec 2026: SVG uploads, visitor text shown as HTML in built pages, referral farming (SQL, v112).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scanHtml } from '../lib/scan';
import { serverChecks } from '../lib/sitecheck';
import { SYSTEM, SYSTEM_DB_DOC } from '../lib/prompt';

const page = (script: string, body = '<input id="q"><div id="list"></div>') => `<!doctype html><html><body>${body}<script>${script}</script></body></html>`;
const has = (html: string) => scanHtml(html).some((f) => f.id === 'rawhtml');

// unescaped record data written as HTML is reported
assert.ok(has(page("najm.db.list('c').then(function(rows){document.getElementById('list').innerHTML=rows.map(function(r){return '<li>'+r.data.name+'</li>'}).join('')})")));
assert.ok(has(page("const rows=[];list.innerHTML = rows.map(r => `<li>${r.name}</li>`).join('');fetch('/x')")));
assert.ok(has(page("var q=document.getElementById('q').value;document.getElementById('list').insertAdjacentHTML('beforeend','<p>'+q+'</p>')")));
// the same page with an escaping helper is clean
assert.ok(!has(page("const esc=(v)=>String(v??'').replace(/[&<>]/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));list.innerHTML = rows.map(r => `<li>${esc(r.name)}</li>`).join('');fetch('/x')")));
// static markup with no data source, and textContent, are clean
assert.ok(!has(page("document.getElementById('list').innerHTML='<b>مرحبا</b>'")));
assert.ok(!has(page("document.getElementById('list').textContent=document.getElementById('q').value")));
assert.ok(!has(page("el.innerHTML = `<li>${n}</li>`", '<div id="list"></div>')));
// it reaches the build report as a warning, never as a blocker
const items = serverChecks(page("najm.db.list('c').then(function(rows){document.getElementById('list').innerHTML=rows.map(function(r){return '<li>'+r.data.name+'</li>'}).join('')})"));
assert.equal(items.find((i) => i.id === 'safety-rawhtml')?.level, 'warn');

// the builder is told, for sites and for systems
assert.match(SYSTEM, /VISITOR TEXT IS NEVER HTML/);
assert.match(SYSTEM_DB_DOC, /TEXT FROM PEOPLE IS NEVER HTML/);

// uploads: SVG and other script-carrying documents are refused, photos and office files still pass
const route = readFileSync(new URL('../app/api/upload-url/route.ts', import.meta.url), 'utf8');
const allowed = new RegExp(route.match(/const ALLOWED = \/(.+)\/i;/)![1], 'i');
const refused = new RegExp(route.match(/\|\| \/(.+?)\/i\.test\(raw\)/)![1], 'i');
const ok = (n: string) => allowed.test(n) && !refused.test(n);
for (const n of ['logo.svg', 'logo.SVG', 'a.svgz', 'x.svg.png', 'page.html', 'a.xml', 'run.js', 'photo.jpg.exe']) assert.ok(!ok(n), n);
for (const n of ['logo.png', 'photo.JPG', 'menu.pdf', 'sheet.xlsx', 'clip.mp4', 'font.woff2']) assert.ok(ok(n), n);

// the migration exists and touches only what it says
const sql = readFileSync(new URL('../supabase/schema_v112_security_referral_uploads.sql', import.meta.url), 'utf8');
assert.match(sql, /najm_claim_reward/); assert.match(sql, /najm_uploads_ins/);
assert.ok(!/\bdrop\s+table\b|\bdelete\s+from\b|\btruncate\b/i.test(sql));
console.log('security-dec30 ok');
