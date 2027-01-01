// Tam «تم» API. One Supabase Edge Function holds all business rules.
// It runs with the service role (env provided by Supabase), so tables stay closed to the public key.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const BUCKET = "tam-media";
const CLAIM_SHA = "ed5f4d1ecfebfe837cad1faf869ba5390a389e0acc1be4480e8fedfdde24659f";
const ACTIVE = ["open", "accepted", "on_way", "arrived", "working", "done"];
const LIVE = ["pending", "countered", "agreed"];

class E extends Error { constructor(public code: string) { super(code); } }
const fail = (c: string): never => { throw new E(c); };
type J = Record<string, any>;

// ---------- small helpers ----------
async function q<T = any>(p: PromiseLike<{ data: T; error: any }>): Promise<T> {
  const { data, error } = await p;
  if (error) { console.error("db", error.message); fail("DB"); }
  return data;
}
const one = (t: string, col: string, v: unknown) => q(db.from(t).select("*").eq(col, v).maybeSingle());
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const rnd = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)).buffer);

async function pbkdf2(pass: string, salt: string, iter = 120000) {
  const k = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: iter }, k, 256));
}
async function hashPass(p: string) { const s = rnd(16); return `pbkdf2$120000$${s}$${await pbkdf2(p, s)}`; }
async function checkPass(p: string, h: string) {
  const [, it, s, v] = (h || "").split("$"); if (!v) return false;
  const got = await pbkdf2(p, s, Number(it));
  let d = 0; for (let i = 0; i < v.length; i++) d |= v.charCodeAt(i) ^ got.charCodeAt(i);
  return d === 0 && got.length === v.length;
}
const normPhone = (p: string) => String(p || "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
const km = (a1?: number | null, o1?: number | null, a2?: number | null, o2?: number | null) => {
  if (a1 == null || o1 == null || a2 == null || o2 == null) return null;
  const r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(a2 - a1) / 2) ** 2 + Math.cos(r(a1)) * Math.cos(r(a2)) * Math.sin(r(o2 - o1) / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(h)) * 10) / 10;
};
const rating = (u: J) => (u?.rating_n > 0 ? Math.round((u.rating_sum / u.rating_n) * 10) / 10 : null);
const clip = (s: unknown, n: number) => (s == null ? null : String(s).slice(0, n));
const ago = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();

let setCache: { at: number; v: J } | null = null;
async function settings(): Promise<J> {
  if (setCache && Date.now() - setCache.at < 30e3) return setCache.v;
  const rows = await q(db.from("tam_settings").select("key,value"));
  const v: J = {}; for (const r of rows as J[]) v[r.key] = r.value;
  setCache = { at: Date.now(), v }; return v;
}
const num = async (k: string) => Number((await settings())[k]);

async function uid(token?: string | null): Promise<string> {
  if (!token) fail("AUTH");
  const s = await q(db.from("tam_sessions").select("user_id,expires_at,tam_users(blocked)").eq("token", token).maybeSingle()) as J;
  if (!s || new Date(s.expires_at) < new Date()) fail("AUTH");
  if (s.tam_users?.blocked) fail("BLOCKED");
  return s.user_id;
}
async function newSession(u: string) {
  const t = rnd(24); await q(db.from("tam_sessions").insert({ token: t, user_id: u })); return t;
}

function level(p: J | null, u: J) {
  const r = rating(u) ?? 0, j = p?.jobs_done ?? 0;
  return j >= 60 && r >= 4.7 ? "gold" : j >= 20 && r >= 4.5 ? "silver" : "bronze";
}
async function proJson(id: string): Promise<J | null> {
  const u = await one("tam_users", "id", id) as J; if (!u) return null;
  const p = await one("tam_pros", "user_id", id) as J;
  return { id: u.id, name: u.name, photo: p?.photo ?? null, trades: p?.trades ?? [], years: p?.years ?? 0, bio: p?.bio ?? null, kind: p?.kind ?? null,
    rating: rating(u), rating_n: u.rating_n, jobs: p?.jobs_done ?? 0, portfolio: p?.portfolio ?? [], verified: p?.status === "approved",
    level: level(p, u), since: u.created_at };
}
async function commissionRate(pro: string, trade: string) {
  const t = await one("tam_trades", "id", trade) as J; const pj = await proJson(pro);
  const cut = pj?.level === "gold" ? 0.02 : pj?.level === "silver" ? 0.01 : 0;
  return Math.max(0.05, Number(t?.commission ?? 0.1) - cut);
}
const r2 = (n: number) => Math.round(n * 100) / 100;

// ---------- account ----------
async function me(u: string) {
  const x = await one("tam_users", "id", u) as J;
  const res: J = { id: x.id, name: x.name, phone: x.phone, role: x.role, city: x.city, lang: x.lang, rating: rating(x) };
  if (x.role === "pro" || x.role === "admin") {
    const p = await one("tam_pros", "user_id", u) as J;
    if (p) {
      const docs = await q(db.from("tam_docs").select("kind").eq("user_id", u)) as J[];
      const { lat: _a, lng: _b, ...rest } = p;
      res.pro = { ...rest, docs: docs.map((d) => d.kind), neg_limit: await num("neg_limit") };
    }
  }
  return res;
}

const F: Record<string, (a: J, tok: string | null) => Promise<unknown>> = {
  async tam_public() {
    const s = await settings();
    const trades = await q(db.from("tam_trades").select("*").eq("active", true).order("sort")) as J[];
    const [{ count: pros }, { count: jobs }, { count: online }] = await Promise.all([
      db.from("tam_pros").select("*", { count: "exact", head: true }).eq("status", "approved"),
      db.from("tam_orders").select("*", { count: "exact", head: true }).eq("status", "completed"),
      db.from("tam_pros").select("*", { count: "exact", head: true }).eq("online", true).gt("loc_at", ago(0.5)),
    ]);
    return { trades: trades.map((t) => ({ id: t.id, ar: t.name_ar, en: t.name_en, icon: t.icon, grp: t.grp, min_price: t.min_price, warranty_days: t.warranty_days })),
      stats: { pros: pros ?? 0, jobs: jobs ?? 0, online: online ?? 0 }, support_wa: s.support_wa, visit_fee: s.visit_fee, max_rounds: s.max_rounds };
  },

  async tam_register(a) {
    const ph = normPhone(a.p_phone); const role = a.p_role === "pro" ? "pro" : "customer";
    if (ph.length < 10) fail("PHONE");
    if (String(a.p_pass || "").length < 6) fail("PASS");
    if (String(a.p_name || "").trim().length < 2) fail("NAME");
    if (await one("tam_users", "phone", ph)) fail("EXISTS");
    const u = await q(db.from("tam_users").insert({ phone: ph, name: String(a.p_name).trim().slice(0, 60), pass_hash: await hashPass(a.p_pass), role }).select("id").single()) as J;
    if (role === "pro") await q(db.from("tam_pros").insert({ user_id: u.id }));
    return { token: await newSession(u.id) };
  },
  async tam_login(a) {
    const u = await one("tam_users", "phone", normPhone(a.p_phone)) as J;
    if (!u || !(await checkPass(String(a.p_pass || ""), u.pass_hash))) fail("LOGIN");
    if (u.blocked) fail("BLOCKED");
    return { token: await newSession(u.id) };
  },
  async tam_logout(_a, tok) { if (tok) await q(db.from("tam_sessions").delete().eq("token", tok)); return null; },
  async tam_me(_a, tok) { return me(await uid(tok)); },
  async tam_update_me(a, tok) {
    const u = await uid(tok); const p = a.p || {}; const up: J = {};
    if (String(p.name || "").trim()) up.name = String(p.name).trim().slice(0, 60);
    if (p.city) up.city = clip(p.city, 40); if (p.lang) up.lang = p.lang === "en" ? "en" : "ar";
    if (String(p.new_pass || "").length >= 6) up.pass_hash = await hashPass(p.new_pass);
    if (Object.keys(up).length) await q(db.from("tam_users").update(up).eq("id", u));
    return me(u);
  },
  async tam_claim_admin(a, tok) {
    const u = await uid(tok);
    if ((await sha256(String(a.p_code || ""))) !== CLAIM_SHA) fail("CODE");
    const { count } = await db.from("tam_users").select("*", { count: "exact", head: true }).eq("role", "admin");
    if ((count ?? 0) > 0) fail("CODE");
    await q(db.from("tam_users").update({ role: "admin" }).eq("id", u));
    await q(db.from("tam_pros").upsert({ user_id: u }, { onConflict: "user_id", ignoreDuplicates: true }));
    return me(u);
  },

  // ---------- craftsman ----------
  async tam_pro_save(a, tok) {
    const u = await uid(tok); const p = a.p || {};
    await q(db.from("tam_pros").upsert({ user_id: u }, { onConflict: "user_id", ignoreDuplicates: true }));
    const x = await one("tam_users", "id", u) as J;
    if (x.role === "customer") await q(db.from("tam_users").update({ role: "pro" }).eq("id", u));
    const up: J = {};
    if (Array.isArray(p.trades)) {
      const ok = new Set(((await q(db.from("tam_trades").select("id"))) as J[]).map((t) => t.id));
      up.trades = p.trades.filter((t: string) => ok.has(t)).slice(0, 6);
    }
    if (p.bio != null) up.bio = clip(p.bio, 800);
    if (p.years != null) up.years = Math.max(0, Math.min(60, parseInt(p.years) || 0));
    if (p.kind) up.kind = p.kind === "company" ? "company" : "solo";
    if (p.photo != null) up.photo = clip(p.photo, 500);
    if (p.areas != null) up.areas = clip(p.areas, 300);
    if (Array.isArray(p.portfolio)) up.portfolio = p.portfolio.slice(0, 12).map((s: string) => String(s).slice(0, 500));
    if (Object.keys(up).length) await q(db.from("tam_pros").update(up).eq("user_id", u));
    return me(u);
  },
  async tam_pro_doc(a, tok) {
    const u = await uid(tok);
    if (!["id_front", "id_back", "selfie", "record", "license"].includes(a.p_kind)) fail("KIND");
    if (String(a.p_data || "").length > 1_500_000) fail("BIG");
    await q(db.from("tam_docs").delete().eq("user_id", u).eq("kind", a.p_kind));
    await q(db.from("tam_docs").insert({ user_id: u, kind: a.p_kind, data: a.p_data }));
    return null;
  },
  async tam_pro_submit(_a, tok) {
    const u = await uid(tok); const p = await one("tam_pros", "user_id", u) as J;
    if (!p || !(p.trades || []).length) fail("TRADES");
    const d = await q(db.from("tam_docs").select("kind").eq("user_id", u).in("kind", ["id_front", "id_back", "selfie"])) as J[];
    if (new Set(d.map((x) => x.kind)).size < 3) fail("DOCS");
    if (["draft", "rejected"].includes(p.status)) await q(db.from("tam_pros").update({ status: "pending", submitted_at: new Date().toISOString() }).eq("user_id", u));
    return me(u);
  },
  async tam_pro_online(a, tok) {
    const u = await uid(tok); const p = await one("tam_pros", "user_id", u) as J;
    if (a.p_on && p?.status !== "approved") fail("NOT_APPROVED");
    if (a.p_on && Number(p.balance) < -(await num("neg_limit"))) fail("BALANCE");
    const up: J = { online: !!a.p_on };
    if (a.p_lat != null) Object.assign(up, { lat: a.p_lat, lng: a.p_lng, loc_at: new Date().toISOString() });
    await q(db.from("tam_pros").update(up).eq("user_id", u));
    return { online: !!a.p_on };
  },
  async tam_pro_loc(a, tok) {
    const u = await uid(tok);
    await q(db.from("tam_pros").update({ lat: a.p_lat, lng: a.p_lng, loc_at: new Date().toISOString() }).eq("user_id", u));
    return null;
  },
  async tam_pro_reviews(a) {
    const pro = await proJson(a.p_pro); if (!pro) fail("NOT_FOUND");
    const rs = await q(db.from("tam_reviews").select("stars,body,created_at,from_id,order_id").eq("to_id", a.p_pro).order("created_at", { ascending: false }).limit(30)) as J[];
    const reviews = [];
    for (const r of rs) {
      const by = await one("tam_users", "id", r.from_id) as J; const o = await one("tam_orders", "id", r.order_id) as J;
      reviews.push({ stars: r.stars, body: r.body, at: r.created_at, by: String(by?.name || "").split(" ")[0], trade: o?.trade_id });
    }
    return { pro, reviews };
  },

  // ---------- orders ----------
  async tam_order_create(a, tok) {
    const u = await uid(tok); const p = a.p || {};
    const tr = await one("tam_trades", "id", p.trade_id) as J; if (!tr || !tr.active) fail("TRADE");
    const price = parseInt(p.offer_price);
    if (!price || price < tr.min_price) fail(`MIN_PRICE:${tr.min_price}`);
    if (p.lat == null) fail("LOCATION");
    const { count } = await db.from("tam_orders").select("*", { count: "exact", head: true }).eq("customer_id", u).in("status", ACTIVE);
    if ((count ?? 0) >= 5) fail("TOO_MANY");
    const o = await q(db.from("tam_orders").insert({ customer_id: u, trade_id: tr.id, title: clip(p.title, 120), description: clip(p.description, 2000),
      media: (Array.isArray(p.media) ? p.media : []).slice(0, 8), voice: clip(p.voice, 500), ai: p.ai ?? null, lat: +p.lat, lng: +p.lng,
      address: clip(p.address, 300), when_at: p.when_at || null, urgent: !!p.urgent, offer_price: price }).select("id").single()) as J;
    return { id: o.id };
  },
  async tam_order_get(a, tok) { return orderGet(await uid(tok), a.p_id); },
  async tam_orders_mine(_a, tok) {
    const u = await uid(tok);
    await q(db.from("tam_orders").update({ status: "expired" }).eq("customer_id", u).eq("status", "open").lt("created_at", ago(24)));
    const os = await q(db.from("tam_orders").select("*").or(`customer_id.eq.${u},pro_id.eq.${u}`).order("created_at", { ascending: false }).limit(100)) as J[];
    const out = [];
    for (const o of os) {
      const { count } = await db.from("tam_offers").select("*", { count: "exact", head: true }).eq("order_id", o.id).in("status", LIVE);
      const otherId = o.customer_id === u ? o.pro_id : o.customer_id;
      const other = otherId ? (await one("tam_users", "id", otherId) as J)?.name : null;
      out.push({ id: o.id, code: o.code, trade_id: o.trade_id, title: o.title, status: o.status, offer_price: o.offer_price, final_price: o.final_price,
        media: (o.media || []).slice(0, 1), created_at: o.created_at, as: o.customer_id === u ? "customer" : "pro", offers_n: count ?? 0, other });
    }
    return out;
  },
  async tam_feed(_a, tok) {
    const u = await uid(tok); const p = await one("tam_pros", "user_id", u) as J;
    if (!p || p.status !== "approved" || !(p.trades || []).length) return [];
    const rad = await num("radius_km");
    const os = await q(db.from("tam_orders").select("*").eq("status", "open").in("trade_id", p.trades).neq("customer_id", u)
      .gt("created_at", ago(24)).order("created_at", { ascending: false }).limit(120)) as J[];
    const out = [];
    for (const o of os) {
      const d = km(p.lat, p.lng, o.lat, o.lng);
      if (d != null && d > rad) continue;
      const offs = await q(db.from("tam_offers").select("id,price,status,counter_price,pro_id").eq("order_id", o.id)) as J[];
      const mine = offs.find((f) => f.pro_id === u);
      out.push({ id: o.id, code: o.code, trade_id: o.trade_id, title: o.title, description: clip(o.description, 160), media: (o.media || []).slice(0, 3),
        offer_price: o.offer_price, urgent: o.urgent, when_at: o.when_at, created_at: o.created_at, address: o.address, distance_km: d, ai: o.ai,
        offers_n: offs.length, my_offer: mine ? { id: mine.id, price: mine.price, status: mine.status, counter_price: mine.counter_price } : null });
      if (out.length >= 60) break;
    }
    return out;
  },
  async tam_offer(a, tok) {
    const u = await uid(tok); const p = a.p || {};
    const pr = await one("tam_pros", "user_id", u) as J;
    if (pr?.status !== "approved") fail("NOT_APPROVED");
    if (Number(pr.balance) < -(await num("neg_limit"))) fail("BALANCE");
    const o = await one("tam_orders", "id", a.p_order) as J;
    if (!o || o.status !== "open") fail("CLOSED");
    if (!(pr.trades || []).includes(o.trade_id) || o.customer_id === u) fail("FORBIDDEN");
    const tr = await one("tam_trades", "id", o.trade_id) as J;
    const price = Number(p.price);
    if (!price || price < tr.min_price) fail(`MIN_PRICE:${tr.min_price}`);
    const maxr = await num("max_rounds");
    const f = await q(db.from("tam_offers").select("*").eq("order_id", o.id).eq("pro_id", u).maybeSingle()) as J;
    if (!f) {
      return q(db.from("tam_offers").insert({ order_id: o.id, pro_id: u, price, eta_min: parseInt(p.eta_min) || 30, parts_included: !!p.parts_included,
        warranty_days: p.warranty_days != null ? parseInt(p.warranty_days) : tr.warranty_days, note: clip(p.note, 500) }).select("*").single());
    }
    if (["lost", "accepted"].includes(f.status)) fail("CLOSED");
    if (f.status === "countered" && f.rounds >= maxr) fail("ROUNDS");
    return q(db.from("tam_offers").update({ price, eta_min: p.eta_min != null ? parseInt(p.eta_min) : f.eta_min,
      parts_included: p.parts_included != null ? !!p.parts_included : f.parts_included,
      warranty_days: p.warranty_days != null ? parseInt(p.warranty_days) : f.warranty_days, note: p.note != null ? clip(p.note, 500) : f.note,
      status: f.counter_price != null && price === Number(f.counter_price) ? "agreed" : "pending",
      rounds: f.rounds + (f.status === "countered" ? 1 : 0), updated_at: new Date().toISOString() }).eq("id", f.id).select("*").single());
  },
  async tam_offer_withdraw(a, tok) {
    const u = await uid(tok);
    await q(db.from("tam_offers").update({ status: "withdrawn", updated_at: new Date().toISOString() }).eq("id", a.p_offer).eq("pro_id", u).in("status", LIVE));
    return null;
  },
  async tam_counter(a, tok) {
    const u = await uid(tok); const f = await one("tam_offers", "id", a.p_offer) as J; if (!f) fail("NOT_FOUND");
    const o = await one("tam_orders", "id", f.order_id) as J;
    if (o.customer_id !== u) fail("FORBIDDEN"); if (o.status !== "open") fail("CLOSED");
    if (f.status !== "pending") fail("STATE"); if (f.rounds >= (await num("max_rounds"))) fail("ROUNDS");
    const tr = await one("tam_trades", "id", o.trade_id) as J; const price = Number(a.p_price);
    if (!price || price < tr.min_price) fail(`MIN_PRICE:${tr.min_price}`);
    if (price >= Number(f.price)) fail("COUNTER_HIGH");
    return q(db.from("tam_offers").update({ counter_price: price, status: "countered", updated_at: new Date().toISOString() }).eq("id", f.id).eq("status", "pending").select("*").single());
  },
  async tam_counter_reply(a, tok) {
    const u = await uid(tok); const f = await one("tam_offers", "id", a.p_offer) as J;
    if (!f || f.pro_id !== u || f.status !== "countered") fail("STATE");
    const o = await one("tam_orders", "id", f.order_id) as J; if (o.status !== "open") fail("CLOSED");
    const up: J = a.p_accept ? { price: f.counter_price, status: "agreed" } : { status: "pending" };
    return q(db.from("tam_offers").update({ ...up, rounds: f.rounds + 1, updated_at: new Date().toISOString() }).eq("id", f.id).eq("status", "countered").select("*").single());
  },
  async tam_choose(a, tok) {
    const u = await uid(tok); const f = await one("tam_offers", "id", a.p_offer) as J; if (!f) fail("NOT_FOUND");
    const o = await one("tam_orders", "id", f.order_id) as J;
    if (o.customer_id !== u) fail("FORBIDDEN"); if (o.status !== "open") fail("CLOSED");
    if (!["pending", "agreed"].includes(f.status)) fail("STATE");
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0");
    const now = new Date().toISOString();
    // guard on status='open' so two taps cannot both win
    const upd = await q(db.from("tam_orders").update({ status: "accepted", pro_id: f.pro_id, offer_id: f.id, final_price: f.price, accepted_at: now, start_code: code })
      .eq("id", o.id).eq("status", "open").select("id")) as J[];
    if (!upd.length) fail("CLOSED");
    await q(db.from("tam_offers").update({ status: "accepted", updated_at: now }).eq("id", f.id));
    await q(db.from("tam_offers").update({ status: "lost", updated_at: now }).eq("order_id", o.id).neq("id", f.id).in("status", LIVE));
    return orderGet(u, o.id);
  },
  async tam_order_action(a, tok) {
    const u = await uid(tok); const act = a.p_action; const p = a.p || {};
    const o = await one("tam_orders", "id", a.p_id) as J; if (!o) fail("NOT_FOUND");
    if (["on_way", "arrived", "start", "done", "pro_cancel"].includes(act) && o.pro_id !== u) fail("FORBIDDEN");
    if (["confirm", "cancel"].includes(act) && o.customer_id !== u) fail("FORBIDDEN");
    const now = new Date().toISOString();
    const move = async (from: string[], up: J) => {
      if (!from.includes(o.status)) fail("STATE");
      const r = await q(db.from("tam_orders").update(up).eq("id", o.id).in("status", from).select("id")) as J[];
      if (!r.length) fail("STATE");
    };
    switch (act) {
      case "on_way": await move(["accepted"], { status: "on_way" }); break;
      case "arrived": await move(["accepted", "on_way"], { status: "arrived", arrived_at: now }); break;
      case "start":
        if (String(p.code || "") !== o.start_code) fail("CODE");
        await move(["accepted", "on_way", "arrived"], { status: "working", started_at: now, arrived_at: o.arrived_at || now }); break;
      case "done": {
        const { count } = await db.from("tam_extras").select("*", { count: "exact", head: true }).eq("order_id", o.id).eq("status", "pending");
        if ((count ?? 0) > 0) fail("EXTRA_PENDING");
        await move(["working"], { status: "done", done_at: now, done_photo: clip(p.photo, 500) }); break;
      }
      case "confirm": {
        const f = o.offer_id ? await one("tam_offers", "id", o.offer_id) as J : null;
        const ex = await q(db.from("tam_extras").select("amount").eq("order_id", o.id).eq("status", "approved")) as J[];
        const total = Number(o.final_price) + ex.reduce((s, e) => s + Number(e.amount), 0);
        const com = r2(total * (await commissionRate(o.pro_id, o.trade_id)));
        const wd = Number(f?.warranty_days || 0);
        await move(["done"], { status: "completed", completed_at: now, final_price: total, commission: com,
          warranty_until: wd > 0 ? new Date(Date.now() + wd * 864e5).toISOString() : null });
        const pr = await one("tam_pros", "user_id", o.pro_id) as J;
        await q(db.from("tam_pros").update({ balance: r2(Number(pr.balance) - com), jobs_done: pr.jobs_done + 1 }).eq("user_id", o.pro_id));
        await q(db.from("tam_wallet_tx").insert({ user_id: o.pro_id, amount: -com, kind: "commission", order_id: o.id, note: `عمولة طلب #${o.code}` }));
        break;
      }
      case "cancel": {
        const from = ["open", "accepted", "on_way", "arrived", "working"];
        await move(from, { status: "cancelled", cancel_by: u, cancel_reason: clip(p.reason, 300),
          visit_fee: ["arrived", "working"].includes(o.status) ? await num("visit_fee") : 0 });
        await q(db.from("tam_offers").update({ status: "lost" }).eq("order_id", o.id).in("status", LIVE));
        if (o.status !== "open") { const x = await one("tam_users", "id", u) as J; await q(db.from("tam_users").update({ cancel_n: x.cancel_n + 1 }).eq("id", u)); }
        break;
      }
      case "pro_cancel": {
        await move(["accepted", "on_way", "arrived"], { status: "open", pro_id: null, offer_id: null, final_price: null, start_code: null, accepted_at: null, arrived_at: null });
        await q(db.from("tam_offers").update({ status: "withdrawn" }).eq("id", o.offer_id));
        await q(db.from("tam_offers").update({ status: "pending" }).eq("order_id", o.id).eq("status", "lost"));
        const x = await one("tam_users", "id", u) as J; await q(db.from("tam_users").update({ cancel_n: x.cancel_n + 1 }).eq("id", u));
        await q(db.from("tam_messages").insert({ order_id: o.id, sender_id: u, body: `[system] pro_cancel: ${clip(p.reason, 200) || ""}` }));
        return { ok: true, reopened: true };
      }
      default: fail("ACTION");
    }
    return orderGet(u, o.id);
  },
  async tam_extra(a, tok) {
    const u = await uid(tok); const o = await one("tam_orders", "id", a.p_order) as J;
    if (!o || o.pro_id !== u) fail("FORBIDDEN"); if (!["arrived", "working"].includes(o.status)) fail("STATE");
    const amt = Number(a.p_amount); if (!(amt > 0)) fail("AMOUNT");
    await q(db.from("tam_extras").insert({ order_id: o.id, amount: amt, note: clip(a.p_note, 400), photo: clip(a.p_photo, 500) }));
    return orderGet(u, o.id);
  },
  async tam_extra_answer(a, tok) {
    const u = await uid(tok); const e = await one("tam_extras", "id", a.p_extra) as J; if (!e) fail("NOT_FOUND");
    const o = await one("tam_orders", "id", e.order_id) as J;
    if (o.customer_id !== u) fail("FORBIDDEN"); if (e.status !== "pending") fail("STATE");
    await q(db.from("tam_extras").update({ status: a.p_ok ? "approved" : "rejected" }).eq("id", e.id));
    return orderGet(u, o.id);
  },
  async tam_message(a, tok) {
    const u = await uid(tok); const o = await one("tam_orders", "id", a.p_order) as J;
    if (!o || (u !== o.customer_id && u !== o.pro_id)) fail("FORBIDDEN");
    const raw = String(a.p_body || "").slice(0, 1000);
    const b = normDigits(raw).replace(/(\+?\d[\d\s\-]{7,}\d)/g, "•••");
    if (!b.trim() && !a.p_media) fail("EMPTY");
    await q(db.from("tam_messages").insert({ order_id: o.id, sender_id: u, body: b, media: clip(a.p_media, 500) }));
    return { ok: true, masked: b !== raw };
  },
  async tam_review(a, tok) {
    const u = await uid(tok); const o = await one("tam_orders", "id", a.p_order) as J;
    if (!o || o.status !== "completed") fail("STATE");
    const to = u === o.customer_id ? o.pro_id : u === o.pro_id ? o.customer_id : null; if (!to) fail("FORBIDDEN");
    const dup = await q(db.from("tam_reviews").select("id").eq("order_id", o.id).eq("from_id", u)) as J[]; if (dup.length) fail("STATE");
    const s = Math.max(1, Math.min(5, parseInt(a.p_stars) || 5));
    await q(db.from("tam_reviews").insert({ order_id: o.id, from_id: u, to_id: to, stars: s, body: clip(a.p_body, 800) }));
    const t = await one("tam_users", "id", to) as J;
    await q(db.from("tam_users").update({ rating_sum: t.rating_sum + s, rating_n: t.rating_n + 1 }).eq("id", to));
    return orderGet(u, o.id);
  },
  async tam_dispute(a, tok) {
    const u = await uid(tok); const o = await one("tam_orders", "id", a.p_order) as J;
    if (!o || (u !== o.customer_id && u !== o.pro_id)) fail("FORBIDDEN");
    const open = await q(db.from("tam_disputes").select("id").eq("order_id", o.id).eq("status", "open")) as J[]; if (open.length) fail("OPEN");
    await q(db.from("tam_disputes").insert({ order_id: o.id, opened_by: u, reason: clip(a.p_reason, 1500), media: (a.p_media || []).slice(0, 6) }));
    return orderGet(u, o.id);
  },
  async tam_price_hint(a) {
    const os = await q(db.from("tam_orders").select("final_price,lat,lng").eq("trade_id", a.p_trade).eq("status", "completed").limit(500)) as J[];
    const xs = os.filter((o) => a.p_lat == null || (km(a.p_lat, a.p_lng, o.lat, o.lng) ?? 0) < 15).map((o) => Number(o.final_price)).sort((x, y) => x - y);
    const pct = (p: number) => (xs.length ? xs[Math.min(xs.length - 1, Math.floor(p * (xs.length - 1)))] : null);
    return { n: xs.length, p25: pct(0.25), p50: pct(0.5), p75: pct(0.75) };
  },

  // ---------- wallet ----------
  async tam_wallet(_a, tok) { return wallet(await uid(tok)); },
  async tam_topup(a, tok) {
    const u = await uid(tok); const amt = Number(a.p_amount); if (!(amt >= 20)) fail("AMOUNT");
    if (!a.p_receipt) fail("RECEIPT");
    await q(db.from("tam_wallet_tx").insert({ user_id: u, amount: amt, kind: "topup", note: "شحن رصيد", receipt: clip(a.p_receipt, 500), status: "pending" }));
    return wallet(u);
  },

  // ---------- uploads: signed URL into the public media bucket ----------
  async tam_upload_url(a, tok) {
    const u = await uid(tok);
    const ext = ["jpg", "webm", "mp4", "ogg", "m4a", "mp3"].includes(a.ext) ? a.ext : "bin";
    const path = `${clip(a.folder || "orders", 20)!.replace(/[^a-z]/g, "")}/${new Date().toISOString().slice(0, 10)}/${u.slice(0, 8)}-${crypto.randomUUID()}.${ext}`;
    let r = await db.storage.from(BUCKET).createSignedUploadUrl(path);
    if (r.error) { await db.storage.createBucket(BUCKET, { public: true, fileSizeLimit: 25 * 1024 * 1024 }); r = await db.storage.from(BUCKET).createSignedUploadUrl(path); }
    if (r.error) fail("UPLOAD");
    return { path, token: r.data!.token, url: db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl };
  },

  // ---------- admin ----------
  async tam_admin(a, tok) { return admin(await uid(tok), a.p_action, a.p || {}); },
};

const normDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

async function wallet(u: string) {
  const s = await settings(); const p = await one("tam_pros", "user_id", u) as J;
  const mStart = new Date(); mStart.setUTCDate(1); mStart.setUTCHours(0, 0, 0, 0);
  const done = await q(db.from("tam_orders").select("final_price,completed_at").eq("pro_id", u).eq("status", "completed").gt("completed_at", ago(24 * 35))) as J[];
  const m = done.filter((o) => new Date(o.completed_at) >= mStart), w = done.filter((o) => new Date(o.completed_at) > new Date(ago(24 * 7)));
  const tx = await q(db.from("tam_wallet_tx").select("id,amount,kind,order_id,note,status,created_at").eq("user_id", u).order("created_at", { ascending: false }).limit(50));
  const sum = (xs: J[]) => xs.reduce((t, o) => t + Number(o.final_price), 0);
  return { balance: Number(p?.balance ?? 0), neg_limit: s.neg_limit, instapay: s.pay_instapay, vfcash: s.pay_vfcash,
    earned_month: sum(m), jobs_month: m.length, earned_week: sum(w), tx };
}

async function orderGet(u: string, id: string) {
  let o = await one("tam_orders", "id", id) as J; if (!o) fail("NOT_FOUND");
  if (o.status === "open" && new Date(o.created_at) < new Date(ago(24))) {
    await q(db.from("tam_orders").update({ status: "expired" }).eq("id", o.id).eq("status", "open")); o = { ...o, status: "expired" };
  }
  const pr = await one("tam_pros", "user_id", u) as J; const me_ = await one("tam_users", "id", u) as J;
  const role = o.customer_id === u ? "customer" : o.pro_id === u ? "pro"
    : pr?.status === "approved" && o.status === "open" && (pr.trades || []).includes(o.trade_id) ? "bidder"
    : me_?.role === "admin" ? "admin" : null;
  if (!role) fail("FORBIDDEN");
  const cu = await one("tam_users", "id", o.customer_id) as J; const t = await one("tam_trades", "id", o.trade_id) as J;
  const res: J = { id: o.id, code: o.code, trade_id: o.trade_id, title: o.title, description: o.description, media: o.media, voice: o.voice, ai: o.ai,
    address: o.address, lat: o.lat, lng: o.lng, when_at: o.when_at, urgent: o.urgent, offer_price: o.offer_price, status: o.status, final_price: o.final_price,
    done_photo: o.done_photo, created_at: o.created_at, accepted_at: o.accepted_at, arrived_at: o.arrived_at, started_at: o.started_at, done_at: o.done_at,
    completed_at: o.completed_at, warranty_until: o.warranty_until, cancel_reason: o.cancel_reason, visit_fee: o.visit_fee,
    commission: role === "pro" || role === "admin" ? o.commission : null, my_role: role,
    start_code: role === "customer" || role === "admin" ? o.start_code : null,
    customer: { id: cu.id, name: cu.name, rating: rating(cu), rating_n: cu.rating_n },
    trade: t ? { id: t.id, ar: t.name_ar, en: t.name_en, icon: t.icon, min_price: t.min_price, warranty_days: t.warranty_days } : null,
    max_rounds: await num("max_rounds") };
  if (role === "bidder") {
    res.lat = Math.round(o.lat * 100) / 100; res.lng = Math.round(o.lng * 100) / 100; res.distance_km = km(pr.lat, pr.lng, o.lat, o.lng);
    res.customer = { name: String(cu.name).split(" ")[0], rating: rating(cu), rating_n: cu.rating_n };
  }
  let offs = await q(db.from("tam_offers").select("*").eq("order_id", o.id).neq("status", "withdrawn").order("price")) as J[];
  if (!(role === "customer" || role === "admin")) offs = offs.filter((f) => f.pro_id === u);
  res.offers = await Promise.all(offs.map(async (f) => {
    const pp = await one("tam_pros", "user_id", f.pro_id) as J;
    return { id: f.id, price: f.price, eta_min: f.eta_min, parts_included: f.parts_included, warranty_days: f.warranty_days, note: f.note,
      counter_price: f.counter_price, status: f.status, rounds: f.rounds, created_at: f.created_at, pro: await proJson(f.pro_id), distance_km: km(pp?.lat, pp?.lng, o.lat, o.lng) };
  }));
  if (o.pro_id) {
    const pp = await one("tam_pros", "user_id", o.pro_id) as J; const pu = await one("tam_users", "id", o.pro_id) as J;
    res.pro = { ...(await proJson(o.pro_id)), ...(["accepted", "on_way", "arrived"].includes(o.status) ? { lat: pp?.lat, lng: pp?.lng, loc_at: pp?.loc_at } : {}),
      // phone is shared only once the job is booked, so the two can call each other
      ...(role === "customer" && ["accepted", "on_way", "arrived", "working", "done"].includes(o.status) ? { phone: pu?.phone } : {}) };
    if (role === "pro" && ["accepted", "on_way", "arrived", "working", "done"].includes(o.status)) res.customer.phone = cu.phone;
  }
  if (role !== "bidder") {
    const [ex, ms, rv, ds] = await Promise.all([
      q(db.from("tam_extras").select("*").eq("order_id", o.id).order("created_at")),
      q(db.from("tam_messages").select("*").eq("order_id", o.id).order("id")),
      q(db.from("tam_reviews").select("from_id,stars,body").eq("order_id", o.id)),
      q(db.from("tam_disputes").select("*").eq("order_id", o.id).order("created_at", { ascending: false }).limit(1)),
    ]) as J[][];
    res.extras = ex;
    res.messages = ms.map((m) => ({ id: m.id, mine: m.sender_id === u, sender: m.sender_id, body: m.body, media: m.media, at: m.created_at }));
    res.reviews = rv.map((r) => ({ from: r.from_id, mine: r.from_id === u, stars: r.stars, body: r.body }));
    res.dispute = ds[0] ?? null;
  }
  return res;
}

async function admin(u: string, act: string, p: J) {
  const x = await one("tam_users", "id", u) as J; if (x?.role !== "admin") fail("FORBIDDEN");
  const cnt = async (t: string, f: (b: any) => any) => (await f(db.from(t).select("*", { count: "exact", head: true }))).count ?? 0;
  const ok = { ok: true };
  switch (act) {
    case "stats": {
      const os = await q(db.from("tam_orders").select("status,final_price,commission,completed_at,created_at,trade_id").limit(10000)) as J[];
      const ps = await q(db.from("tam_pros").select("status")) as J[];
      const by = (xs: J[], k: string) => xs.reduce((m: J, o) => ((m[o[k]] = (m[o[k]] || 0) + 1), m), {});
      const comp = os.filter((o) => o.status === "completed");
      const trades: J = {}; for (const o of os) { const t = (trades[o.trade_id] ||= { trade: o.trade_id, n: 0, s: 0, c: 0 }); t.n++; if (o.final_price) { t.s += Number(o.final_price); t.c++; } }
      const daily: J = {}; for (const o of os) if (new Date(o.created_at) > new Date(ago(24 * 14))) { const d = o.created_at.slice(0, 10); daily[d] = (daily[d] || 0) + 1; }
      return { users: await cnt("tam_users", (b) => b.eq("role", "customer")), pros: by(ps, "status"),
        online: await cnt("tam_pros", (b) => b.eq("online", true).gt("loc_at", ago(0.5))), orders: by(os, "status"),
        gmv: comp.reduce((s, o) => s + Number(o.final_price), 0), commission: comp.reduce((s, o) => s + Number(o.commission), 0),
        gmv_7d: comp.filter((o) => new Date(o.completed_at) > new Date(ago(168))).reduce((s, o) => s + Number(o.final_price), 0),
        disputes_open: await cnt("tam_disputes", (b) => b.eq("status", "open")),
        topups_pending: await cnt("tam_wallet_tx", (b) => b.eq("kind", "topup").eq("status", "pending")),
        by_trade: Object.values(trades).map((t: any) => ({ trade: t.trade, n: t.n, avg: t.c ? Math.round(t.s / t.c) : null })).sort((a: any, b: any) => b.n - a.n),
        daily: Object.entries(daily).sort().map(([d, n]) => ({ d, n })),
        cancel_rate: os.length ? Math.round((1000 * os.filter((o) => o.status === "cancelled").length) / os.length) / 10 : 0 };
    }
    case "pros": {
      let b = db.from("tam_pros").select("*").order("submitted_at", { ascending: false, nullsFirst: false }); if (p.status) b = b.eq("status", p.status);
      const ps = await q(b) as J[];
      return Promise.all(ps.map(async (pp) => { const uu = await one("tam_users", "id", pp.user_id) as J;
        return { ...(await proJson(pp.user_id)), status: pp.status, phone: uu.phone, submitted_at: pp.submitted_at, balance: pp.balance, online: pp.online,
          cancel_n: uu.cancel_n, blocked: uu.blocked, reject_reason: pp.reject_reason, areas: pp.areas }; }));
    }
    case "pro_docs": {
      const ds = await q(db.from("tam_docs").select("kind,data").eq("user_id", p.id)) as J[];
      return Object.fromEntries(ds.map((d) => [d.kind, d.data]));
    }
    case "pro_status": {
      if (!["approved", "rejected", "suspended", "pending"].includes(p.status)) fail("STATE");
      const up: J = { status: p.status, reject_reason: clip(p.reason, 300) };
      if (p.status === "approved") up.approved_at = new Date().toISOString(); else up.online = false;
      await q(db.from("tam_pros").update(up).eq("user_id", p.id)); return ok;
    }
    case "orders": {
      let b = db.from("tam_orders").select("*").order("created_at", { ascending: false }).limit(300); if (p.status) b = b.eq("status", p.status);
      const os = await q(b) as J[];
      return Promise.all(os.map(async (o) => { const c = await one("tam_users", "id", o.customer_id) as J; const pu = o.pro_id ? await one("tam_users", "id", o.pro_id) as J : null;
        const { count } = await db.from("tam_offers").select("*", { count: "exact", head: true }).eq("order_id", o.id);
        return { id: o.id, code: o.code, trade_id: o.trade_id, title: o.title, status: o.status, offer_price: o.offer_price, final_price: o.final_price,
          commission: o.commission, created_at: o.created_at, customer: c?.name, customer_phone: c?.phone, pro: pu?.name, offers_n: count ?? 0 }; }));
    }
    case "disputes": {
      const ds = await q(db.from("tam_disputes").select("*").order("created_at", { ascending: false }).limit(200)) as J[];
      return Promise.all(ds.map(async (d) => { const o = await one("tam_orders", "id", d.order_id) as J; const b = await one("tam_users", "id", d.opened_by) as J;
        return { ...d, code: o?.code, title: o?.title, by: b?.name }; }));
    }
    case "dispute_resolve": {
      const d = await one("tam_disputes", "id", p.id) as J; if (!d || d.status !== "open") fail("STATE");
      await q(db.from("tam_disputes").update({ status: "resolved", resolution: clip(p.resolution, 1000), resolved_at: new Date().toISOString() }).eq("id", d.id));
      if (p.refund_commission) {
        const o = await one("tam_orders", "id", d.order_id) as J;
        if (o?.pro_id && Number(o.commission) > 0) {
          const pp = await one("tam_pros", "user_id", o.pro_id) as J;
          await q(db.from("tam_pros").update({ balance: r2(Number(pp.balance) + Number(o.commission)) }).eq("user_id", o.pro_id));
          await q(db.from("tam_wallet_tx").insert({ user_id: o.pro_id, amount: o.commission, kind: "refund", order_id: o.id, note: `استرداد عمولة طلب #${o.code}` }));
        }
      }
      return ok;
    }
    case "topups": {
      const ts = await q(db.from("tam_wallet_tx").select("*").eq("kind", "topup").order("created_at", { ascending: false }).limit(100)) as J[];
      return Promise.all(ts.map(async (t) => { const uu = await one("tam_users", "id", t.user_id) as J; return { ...t, name: uu?.name, phone: uu?.phone }; }));
    }
    case "topup_set": {
      const t = await one("tam_wallet_tx", "id", p.id) as J; if (!t || t.status !== "pending") fail("STATE");
      const r = await q(db.from("tam_wallet_tx").update({ status: p.ok ? "done" : "rejected" }).eq("id", t.id).eq("status", "pending").select("id")) as J[];
      if (r.length && p.ok) { const pp = await one("tam_pros", "user_id", t.user_id) as J; await q(db.from("tam_pros").update({ balance: r2(Number(pp.balance) + Number(t.amount)) }).eq("user_id", t.user_id)); }
      return ok;
    }
    case "adjust": {
      const amt = Number(p.amount); if (!amt) fail("AMOUNT");
      const pp = await one("tam_pros", "user_id", p.id) as J; if (!pp) fail("NOT_FOUND");
      await q(db.from("tam_pros").update({ balance: r2(Number(pp.balance) + amt) }).eq("user_id", p.id));
      await q(db.from("tam_wallet_tx").insert({ user_id: p.id, amount: amt, kind: "adjust", note: clip(p.note, 200) || "تسوية إدارية" }));
      return ok;
    }
    case "users": {
      const us = await q(db.from("tam_users").select("id,name,phone,role,blocked,cancel_n,created_at,rating_sum,rating_n").order("created_at", { ascending: false }).limit(500)) as J[];
      return Promise.all(us.map(async (x) => ({ id: x.id, name: x.name, phone: x.phone, role: x.role, blocked: x.blocked, cancel_n: x.cancel_n, created_at: x.created_at,
        rating: rating(x), orders: await cnt("tam_orders", (b) => b.eq("customer_id", x.id)) })));
    }
    case "block": {
      const t = await one("tam_users", "id", p.id) as J; if (!t || t.role === "admin") fail("FORBIDDEN");
      await q(db.from("tam_users").update({ blocked: !!p.blocked }).eq("id", p.id));
      if (p.blocked) { await q(db.from("tam_sessions").delete().eq("user_id", p.id)); await q(db.from("tam_pros").update({ online: false }).eq("user_id", p.id)); }
      return ok;
    }
    case "settings": { const s = { ...(await settings()) }; delete s.admin_claim; return s; }
    case "setting_set": {
      const allowed = ["radius_km", "offer_window_min", "max_rounds", "visit_fee", "neg_limit", "cities", "pay_instapay", "pay_vfcash", "support_wa"];
      if (!allowed.includes(p.key)) fail("FORBIDDEN");
      await q(db.from("tam_settings").upsert({ key: p.key, value: p.value }, { onConflict: "key" })); setCache = null; return ok;
    }
    case "trades": return q(db.from("tam_trades").select("*").order("sort"));
    case "trade_set": {
      if (!/^[a-z_]{2,24}$/.test(String(p.id || ""))) fail("STATE");
      await q(db.from("tam_trades").upsert({ id: p.id, name_ar: clip(p.name_ar, 60), name_en: clip(p.name_en, 60), icon: clip(p.icon || "wrench", 30), grp: clip(p.grp || "home", 20),
        min_price: parseInt(p.min_price) || 100, commission: Math.min(0.3, Math.max(0, Number(p.commission ?? 0.1))), warranty_days: parseInt(p.warranty_days) || 0,
        sort: parseInt(p.sort) || 99, active: p.active !== false }, { onConflict: "id" }));
      return ok;
    }
    case "live": {
      const ps = await q(db.from("tam_pros").select("user_id,lat,lng,trades").eq("online", true).not("lat", "is", null).gt("loc_at", ago(0.5))) as J[];
      const pros = await Promise.all(ps.map(async (pp) => ({ id: pp.user_id, name: (await one("tam_users", "id", pp.user_id) as J)?.name, lat: pp.lat, lng: pp.lng, trades: pp.trades })));
      const orders = await q(db.from("tam_orders").select("id,code,lat,lng,status,trade_id").in("status", ["open", "accepted", "on_way", "arrived", "working"]));
      return { pros, orders };
    }
  }
  return fail("ACTION");
}

// ---------- HTTP ----------
const ORIGINS = [/^https:\/\/([a-z0-9-]+\.)*theplanetco\.com$/, /^https:\/\/[a-z0-9-]+\.vercel\.app$/, /^http:\/\/localhost(:\d+)?$/];
Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const cors: Record<string, string> = {
    "Access-Control-Allow-Origin": ORIGINS.some((r) => r.test(origin)) ? origin : "https://tam.theplanetco.com",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-tam-token",
    "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin", "Content-Type": "application/json",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ ok: true, service: "tam" }), { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const fn = F[String(body.fn || "")]; if (!fn) fail("ACTION");
    const data = await fn(body.args || {}, req.headers.get("x-tam-token"));
    return new Response(JSON.stringify({ data }), { headers: cors });
  } catch (e) {
    const code = e instanceof E ? e.code : "SERVER";
    if (!(e instanceof E)) console.error(e);
    return new Response(JSON.stringify({ error: code }), { status: 400, headers: cors });
  }
});
