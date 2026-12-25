import assert from 'node:assert/strict';
import { briefMessage, playbookFor } from '../lib/prompt';
import { CRAFT_VERSION, craftFor } from '../lib/craft';
import { REBUILD_RE } from '../lib/intent';

const METHOD = 'HOW A SENIOR BUILDER HANDLES AN ORDER';
const SITE = 'PLANET STUDIO CRAFT FOR WEBSITES';
const SYS = 'PLANET STUDIO CRAFT FOR SYSTEMS';
const EDIT = 'PLANET STUDIO CRAFT WHEN CHANGING AN EXISTING PRODUCT';

// 1. a first build of every project kind starts from the method and the right craft, never both crafts
for (const kind of ['website', 'store', 'menu', 'booking', 'landing', 'app', 'unknown-kind']) {
  const b = briefMessage('محل حلويات في القاهرة', kind, null, null);
  assert(b.includes(METHOD) && b.includes(SITE) && !b.includes(SYS) && !b.includes(EDIT), `site brief ${kind}`);
}
const sysBrief = briefMessage('نظام إدارة محمصة', 'system', null, null);
assert(sysBrief.includes(METHOD) && sysBrief.includes(SYS) && !sysBrief.includes(SITE) && !sysBrief.includes(EDIT), 'system brief');
assert(sysBrief.includes('najm.db.list'), 'system brief keeps the data API');

// 2. a limited change gets the short reminder only; the feature library and payment rules stay
for (const kind of ['website', 'store', 'system']) {
  const e = playbookFor(kind, true);
  assert(e.includes(EDIT) && !e.includes(METHOD) && !e.includes(SITE) && !e.includes(SYS), `edit playbook ${kind}`);
}
assert(playbookFor('store', true).includes('ONLINE PAYMENT') && playbookFor('store', true).includes('PLANET FEATURE LIBRARY FOR WEBSITES'));
assert(playbookFor('system', true).includes('PLANET FEATURE LIBRARY FOR SYSTEMS'));

// 3. an explicit rebuild gets the full method on every channel: web uses the understood scope,
//    WhatsApp and MCP use REBUILD_RE on the owner's words (playbookFor(kind, !REBUILD_RE.test(text)))
const channel = (kind: string, words: string) => playbookFor(kind, !REBUILD_RE.test(words));
for (const words of ['أعد بناء الموقع من الصفر', 'ابنيه من جديد', 'rebuild it from scratch', 'غير التصميم كله']) {
  assert(channel('website', words).includes(METHOD) && channel('website', words).includes(SITE), `rebuild words: ${words}`);
  assert(channel('system', words).includes(SYS), `system rebuild words: ${words}`);
}
for (const words of ['غيّر سعر الكنافة لـ 130', 'change the phone number', 'ضيف قسم العروض', 'خلي الزر أخضر']) {
  assert(channel('website', words).includes(EDIT) && !channel('website', words).includes(METHOD), `small edit words: ${words}`);
}

// 4. the craft carries its own limits: fit before decoration, no invented facts, reduced motion, phone first
const site = craftFor('website');
for (const must of ['FIT BEFORE DECORATION', 'FACTS ARE THE OWNER', 'prefers-reduced-motion', '390px', 'data-najm-needs']) assert(site.includes(must), `site craft has ${must}`);
const sys = craftFor('system');
for (const must of ['EVERY RECORD HAS A LIFE', 'NUMBERS THAT CAN BE TRUSTED', 'SAFE BY DESIGN', 'A FIRST RUN THAT GUIDES']) assert(sys.includes(must), `system craft has ${must}`);

// 5. nothing private in the injected text, and its size stays inside a known budget (cost of every build)
for (const t of [site, sys, craftFor('website', true)]) assert(!/sk-|eyJ[A-Za-z0-9_-]{10}|SUPABASE_SERVICE|password\s*[:=]/i.test(t), 'no secrets in craft');
assert(site.length < 9500 && sys.length < 7500 && craftFor('store', true).length < 900, `craft size budget: site ${site.length}, system ${sys.length}, edit ${craftFor('store', true).length}`);
assert(/^\d{4}-\d{2}-\d{2}\.\d+$/.test(CRAFT_VERSION), 'craft version format');

console.log(`Craft injection cases passed (craft ${CRAFT_VERSION}; site ${site.length} chars, system ${sys.length}, edit ${craftFor('store', true).length})`);
