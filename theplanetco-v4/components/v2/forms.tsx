"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import type { Lang } from "@/content/v2/types";
import { href } from "@/content/v2/dict";

type Opt = { v: string; en: string; ar: string };
const T = (lang: Lang, en: string, ar: string) => (lang === "ar" ? ar : en);

async function sendLead(payload: Record<string, unknown>) {
  const r = await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || "failed");
  return j.id as string;
}

function Choice({ opts, value, onChange, lang, multi = false, cols = 2 }: { opts: Opt[]; value: string | string[]; onChange: (v: string | string[]) => void; lang: Lang; multi?: boolean; cols?: number }) {
  const sel = (v: string) => (multi ? (value as string[]).includes(v) : value === v);
  const toggle = (v: string) => {
    if (!multi) return onChange(v);
    const arr = value as string[];
    onChange(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  };
  return (
    <div className={`grid gap-3 ${cols === 3 ? "sm:grid-cols-3" : cols === 1 ? "" : "sm:grid-cols-2"}`}>
      {opts.map((o) => (
        <button type="button" key={o.v} aria-pressed={sel(o.v)} onClick={() => toggle(o.v)} className="opt">
          <span className={`grid h-5 w-5 shrink-0 place-items-center border transition-colors ${multi ? "rounded-md" : "rounded-full"} ${sel(o.v) ? "border-[var(--color-mint)] bg-[var(--color-mint)] text-black" : "border-[var(--line-2)]"}`}>
            {sel(o.v) && <span className="text-[11px] leading-none">✓</span>}
          </span>
          <span className="font-medium">{T(lang, o.en, o.ar)}</span>
        </button>
      ))}
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mono text-[var(--muted)]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-[var(--muted)]">{hint}</span>}
    </label>
  );
}

function Success({ lang, id, title }: { lang: Lang; id: string; title: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) gsap.fromTo(ref.current.children, { y: 40, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.08, duration: 1, ease: "expo.out" });
  }, []);
  return (
    <div ref={ref} className="py-16 text-center">
      <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-[var(--color-mint)] text-3xl text-black">✓</div>
      <h2 className="display d-lg mt-8">{title}</h2>
      <p className="lead mx-auto mt-5 max-w-lg">{T(lang, "We've got it. A senior member of the team will reply within one working day.", "وصلنا. حد من الفريق هيرد عليك خلال يوم عمل واحد.")}</p>
      <p className="mono mt-6 text-[var(--muted)]" dir="ltr">REF · {id.slice(-8).toUpperCase()}</p>
      <div className="mt-10 flex justify-center gap-3">
        <Link href={href(lang, "/work")} className="btn btn-ghost">
          {T(lang, "Browse our work", "تصفّح أعمالنا")}
        </Link>
        <a href="https://wa.me/201203101104" target="_blank" rel="noopener" className="btn btn-primary">
          WhatsApp
        </a>
      </div>
    </div>
  );
}

/* ===========================================================================
   Quote wizard
   ========================================================================= */

export function QuoteWizard({ lang, services }: { lang: Lang; services: Opt[] }) {
  const [step, setStep] = useState(0);
  const [svc, setSvc] = useState<string[]>([]);
  const [size, setSize] = useState("");
  const [markets, setMarkets] = useState<string[]>([]);
  const [budget, setBudget] = useState("");
  const [model, setModel] = useState("");
  const [timeline, setTimeline] = useState("");
  const [c, setC] = useState({ name: "", email: "", phone: "", company: "", notes: "", website: "" });
  const [state, setState] = useState<"idle" | "sending" | "error">("idle");
  const [done, setDone] = useState("");
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const s = new URLSearchParams(location.search).get("s");
    if (s && services.some((o) => o.v === s)) setSvc([s]);
  }, [services]);

  useEffect(() => {
    if (panel.current) gsap.fromTo(panel.current, { x: lang === "ar" ? -40 : 40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.7, ease: "expo.out" });
  }, [step, lang]);

  const steps = [T(lang, "Services", "الخدمات"), T(lang, "Company", "الشركة"), T(lang, "Budget", "الميزانية"), T(lang, "Contact", "التواصل")];
  const can = [svc.length > 0, !!size, !!budget && !!timeline, c.name.length > 1 && /.+@.+\..+/.test(c.email)][step];

  const submit = async () => {
    setState("sending");
    try {
      const id = await sendLead({
        kind: "quote",
        lang,
        name: c.name,
        email: c.email,
        phone: c.phone,
        company: c.company,
        website: c.website,
        data: { services: svc, companySize: size, markets, engagement: model, budget, timeline, notes: c.notes },
      });
      setDone(id);
    } catch {
      setState("error");
    }
  };

  if (done) return <Success lang={lang} id={done} title={T(lang, "Request received.", "الطلب وصل.")} />;

  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <aside className="lg:col-span-3">
        <ol className="flex gap-2 lg:sticky lg:top-28 lg:flex-col lg:gap-1">
          {steps.map((s, i) => (
            <li key={s} className="flex-1">
              <button type="button" disabled={i > step} onClick={() => setStep(i)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-start transition-colors ${i === step ? "bg-[var(--surface-2)]" : ""}`}>
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${i < step ? "bg-[var(--color-mint)] text-black" : i === step ? "border border-[var(--color-mint)] text-[var(--mint-ink)]" : "border border-[var(--line-2)] text-[var(--muted)]"}`}>
                  {i < step ? "✓" : i + 1}
                </span>
                <span className={`hidden text-sm font-medium sm:inline ${i > step ? "text-[var(--muted)]" : ""}`}>{s}</span>
              </button>
            </li>
          ))}
        </ol>
      </aside>
      <div className="lg:col-span-9">
        <div className="mb-10 h-px w-full bg-[var(--line)]">
          <div className="h-px bg-[var(--color-mint)] transition-all duration-700" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>
        <div ref={panel}>
          {step === 0 && (
            <>
              <h2 className="display d-md">{T(lang, "What do you need?", "محتاج إيه؟")}</h2>
              <p className="mt-3 text-[var(--muted)]">{T(lang, "Pick everything that applies.", "اختار كل اللي ينطبق.")}</p>
              <div className="mt-8">
                <Choice lang={lang} multi opts={services} value={svc} onChange={(v) => setSvc(v as string[])} />
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <h2 className="display d-md">{T(lang, "About your company", "عن شركتك")}</h2>
              <p className="mono mb-4 mt-8 text-[var(--muted)]">{T(lang, "Team size", "حجم الفريق")}</p>
              <Choice lang={lang} cols={2} value={size} onChange={(v) => setSize(v as string)} opts={[{ v: "1-10", en: "1–10 people", ar: "1–10 أشخاص" }, { v: "11-50", en: "11–50 people", ar: "11–50 شخص" }, { v: "51-200", en: "51–200 people", ar: "51–200 شخص" }, { v: "200+", en: "200+ people", ar: "+200 شخص" }]} />
              <p className="mono mb-4 mt-10 text-[var(--muted)]">{T(lang, "Markets", "الأسواق")}</p>
              <Choice lang={lang} multi cols={3} value={markets} onChange={(v) => setMarkets(v as string[])} opts={[{ v: "egypt", en: "Egypt", ar: "مصر" }, { v: "gulf", en: "Gulf", ar: "الخليج" }, { v: "levant", en: "Levant", ar: "الشام" }, { v: "europe", en: "Europe", ar: "أوروبا" }, { v: "other", en: "Other", ar: "أخرى" }]} />
            </>
          )}
          {step === 2 && (
            <>
              <h2 className="display d-md">{T(lang, "Budget & timing", "الميزانية والوقت")}</h2>
              <p className="mono mb-4 mt-8 text-[var(--muted)]">{T(lang, "Engagement", "نوع التعاقد")}</p>
              <Choice lang={lang} cols={3} value={model} onChange={(v) => setModel(v as string)} opts={[{ v: "project", en: "One-off project", ar: "مشروع واحد" }, { v: "retainer", en: "Monthly retainer", ar: "عقد شهري" }, { v: "unsure", en: "Not sure yet", ar: "لسه مش متأكد" }]} />
              <p className="mono mb-4 mt-10 text-[var(--muted)]">{T(lang, "Budget (EGP)", "الميزانية (جنيه)")}</p>
              <Choice lang={lang} cols={3} value={budget} onChange={(v) => setBudget(v as string)} opts={[{ v: "<50k", en: "Under 50k", ar: "أقل من 50 ألف" }, { v: "50-150k", en: "50k – 150k", ar: "50 – 150 ألف" }, { v: "150-500k", en: "150k – 500k", ar: "150 – 500 ألف" }, { v: "500k+", en: "500k+", ar: "+500 ألف" }, { v: "unsure", en: "Help me decide", ar: "ساعدوني أحدد" }]} />
              <p className="mono mb-4 mt-10 text-[var(--muted)]">{T(lang, "Timeline", "الجدول الزمني")}</p>
              <Choice lang={lang} cols={2} value={timeline} onChange={(v) => setTimeline(v as string)} opts={[{ v: "asap", en: "As soon as possible", ar: "في أسرع وقت" }, { v: "1m", en: "Within a month", ar: "خلال شهر" }, { v: "3m", en: "Within 3 months", ar: "خلال 3 شهور" }, { v: "flex", en: "Flexible", ar: "مرن" }]} />
            </>
          )}
          {step === 3 && (
            <>
              <h2 className="display d-md">{T(lang, "Where should we send it?", "نبعتلك العرض فين؟")}</h2>
              <div className="mt-8 grid gap-8 sm:grid-cols-2">
                <Field label={T(lang, "Full name *", "الاسم بالكامل *")}>
                  <input className="field" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} autoComplete="name" />
                </Field>
                <Field label={T(lang, "Work email *", "إيميل العمل *")}>
                  <input className="field" type="email" dir="ltr" value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} autoComplete="email" />
                </Field>
                <Field label={T(lang, "Phone / WhatsApp", "الموبايل / واتساب")}>
                  <input className="field" type="tel" dir="ltr" value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} autoComplete="tel" />
                </Field>
                <Field label={T(lang, "Company", "الشركة")}>
                  <input className="field" value={c.company} onChange={(e) => setC({ ...c, company: e.target.value })} autoComplete="organization" />
                </Field>
                <div className="sm:col-span-2">
                  <Field label={T(lang, "Anything else we should know?", "في حاجة تانية حابب نعرفها؟")}>
                    <textarea className="field" value={c.notes} onChange={(e) => setC({ ...c, notes: e.target.value })} />
                  </Field>
                </div>
                <input tabIndex={-1} aria-hidden className="hidden" value={c.website} onChange={(e) => setC({ ...c, website: e.target.value })} />
              </div>
            </>
          )}
        </div>
        {state === "error" && <p className="mt-6 text-sm text-red-400">{T(lang, "Something went wrong. Please try again or message us on WhatsApp.", "حصلت مشكلة. جرّب تاني أو ابعتلنا على واتساب.")}</p>}
        <div className="mt-12 flex items-center justify-between gap-4">
          <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} className={`btn btn-ghost ${step === 0 ? "invisible" : ""}`}>
            {T(lang, "Back", "رجوع")}
          </button>
          {step < steps.length - 1 ? (
            <button type="button" disabled={!can} onClick={() => setStep((s) => s + 1)} className="btn btn-primary disabled:opacity-40">
              {T(lang, "Continue", "التالي")} <span className="arrow">→</span>
            </button>
          ) : (
            <button type="button" disabled={!can || state === "sending"} onClick={submit} className="btn btn-primary disabled:opacity-40">
              {state === "sending" ? T(lang, "Sending…", "جاري الإرسال…") : T(lang, "Request quote", "اطلب العرض")} <span className="arrow">→</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ===========================================================================
   Brief builder — six sections, autosaved, printable summary
   ========================================================================= */

type Brief = Record<string, string | string[] | number>;
const KEY = "planet-brief-v1";

export function BriefBuilder({ lang, services }: { lang: Lang; services: Opt[] }) {
  const [b, setB] = useState<Brief>({ goals: [], markets: [], services: [], assets: [], language: "both", bold: 50, modern: 60, serious: 50 });
  const [sec, setSec] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "error">("idle");
  const [done, setDone] = useState("");
  const [review, setReview] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setB((x) => ({ ...x, ...JSON.parse(raw) }));
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(KEY, JSON.stringify(b));
  }, [b, loaded]);
  useEffect(() => {
    if (panel.current) gsap.fromTo(panel.current, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: "expo.out" });
  }, [sec, review]);

  const s = (k: string) => (b[k] as string) ?? "";
  const set = (k: string, v: string | string[] | number) => setB((x) => ({ ...x, [k]: v }));
  const txt = (k: string, label: string, area = false, ltr = false) => (
    <Field label={label}>
      {area ? <textarea className="field" value={s(k)} onChange={(e) => set(k, e.target.value)} /> : <input className="field" dir={ltr ? "ltr" : undefined} value={s(k)} onChange={(e) => set(k, e.target.value)} />}
    </Field>
  );

  const sections = useMemo(
    () => [
      { title: T(lang, "Your company", "شركتك"), keys: ["company", "industry", "offer"] },
      { title: T(lang, "The challenge", "التحدي"), keys: ["goals", "challenge", "success"] },
      { title: T(lang, "Audience", "الجمهور"), keys: ["audience", "markets"] },
      { title: T(lang, "Scope", "النطاق"), keys: ["services"] },
      { title: T(lang, "Brand & taste", "الذوق والهوية"), keys: ["competitors", "admire"] },
      { title: T(lang, "Budget & contact", "الميزانية والتواصل"), keys: ["budget", "timeline", "name", "email"] },
    ],
    [lang],
  );
  const filled = (k: string) => {
    const v = b[k];
    return Array.isArray(v) ? v.length > 0 : typeof v === "string" ? v.trim().length > 0 : v !== undefined;
  };
  const progress = (i: number) => sections[i].keys.filter(filled).length / sections[i].keys.length;
  const total = Math.round((sections.reduce((a, _, i) => a + progress(i), 0) / sections.length) * 100);
  const canSend = filled("name") && /.+@.+\..+/.test(s("email"));

  const slider = (k: string, left: string, right: string) => (
    <div>
      <div className="mb-2 flex justify-between text-sm">
        <span>{left}</span>
        <span>{right}</span>
      </div>
      <input type="range" min={0} max={100} value={Number(b[k] ?? 50)} onChange={(e) => set(k, Number(e.target.value))} className="w-full accent-[#92C5B4]" />
    </div>
  );

  const submit = async () => {
    setState("sending");
    try {
      const { name, email, phone, company, ...rest } = b;
      const id = await sendLead({ kind: "brief", lang, name, email, phone: phone ?? "", company: company ?? "", data: rest });
      localStorage.removeItem(KEY);
      setDone(id);
    } catch {
      setState("error");
    }
  };

  if (done) return <Success lang={lang} id={done} title={T(lang, "Brief received.", "البريف وصل.")} />;

  const labelOf = (opts: Opt[], v: string) => {
    const o = opts.find((x) => x.v === v);
    return o ? T(lang, o.en, o.ar) : v;
  };
  const GOALS: Opt[] = [
    { v: "launch", en: "Launch something new", ar: "إطلاق حاجة جديدة" },
    { v: "sales", en: "Grow sales & leads", ar: "زيادة المبيعات والعملاء" },
    { v: "rebrand", en: "Rebrand / reposition", ar: "تجديد الهوية / التموضع" },
    { v: "awareness", en: "Build awareness", ar: "بناء الوعي بالعلامة" },
    { v: "digital", en: "Digitise operations", ar: "رقمنة التشغيل" },
    { v: "market", en: "Enter a new market", ar: "دخول سوق جديد" },
  ];
  const MARKETS: Opt[] = [
    { v: "egypt", en: "Egypt", ar: "مصر" },
    { v: "gulf", en: "Gulf", ar: "الخليج" },
    { v: "levant", en: "Levant", ar: "الشام" },
    { v: "europe", en: "Europe", ar: "أوروبا" },
  ];
  const ASSETS: Opt[] = [
    { v: "logo", en: "Logo", ar: "لوجو" },
    { v: "guidelines", en: "Brand guidelines", ar: "دليل هوية" },
    { v: "website", en: "Website", ar: "موقع" },
    { v: "social", en: "Social accounts", ar: "حسابات سوشيال" },
    { v: "photos", en: "Photos / videos", ar: "صور / فيديوهات" },
    { v: "system", en: "Existing software", ar: "برامج حالية" },
  ];

  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <aside className="lg:col-span-4">
        <div className="card p-6 lg:sticky lg:top-28">
          <div className="flex items-baseline justify-between">
            <span className="mono text-[var(--muted)]">{T(lang, "Brief completeness", "اكتمال البريف")}</span>
            <span className="display text-3xl" dir="ltr">{total}%</span>
          </div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[var(--line)]">
            <div className="h-full rounded-full bg-[var(--color-mint)] transition-all duration-700" style={{ width: `${total}%` }} />
          </div>
          <ol className="mt-6 space-y-1">
            {sections.map((x, i) => (
              <li key={x.title}>
                <button type="button" onClick={() => { setReview(false); setSec(i); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm transition-colors ${i === sec && !review ? "bg-[var(--surface-2)]" : "hover:bg-[var(--surface)]"}`}>
                  <span className="relative grid h-6 w-6 shrink-0 place-items-center">
                    <svg viewBox="0 0 24 24" className="absolute inset-0 -rotate-90">
                      <circle cx="12" cy="12" r="10" fill="none" stroke="var(--line-2)" strokeWidth="2" />
                      <circle cx="12" cy="12" r="10" fill="none" stroke="#92C5B4" strokeWidth="2" strokeDasharray={`${progress(i) * 62.8} 62.8`} />
                    </svg>
                    <span className="text-[10px]">{i + 1}</span>
                  </span>
                  {x.title}
                </button>
              </li>
            ))}
            <li>
              <button type="button" onClick={() => setReview(true)} className={`mt-2 flex w-full items-center justify-center rounded-xl border border-[var(--line-2)] px-3 py-2.5 text-sm font-semibold ${review ? "bg-[var(--color-mint)] text-black" : ""}`}>
                {T(lang, "Review brief", "مراجعة البريف")}
              </button>
            </li>
          </ol>
          <p className="mt-6 text-xs text-[var(--muted)]">{T(lang, "Saved automatically on this device. Come back any time.", "بيتحفظ تلقائيًا على جهازك. ترجع تكمّل في أي وقت.")}</p>
        </div>
      </aside>

      <div className="lg:col-span-8" ref={panel}>
        {!review && (
          <>
            <p className="mono text-[var(--muted)]" dir="ltr">
              {String(sec + 1).padStart(2, "0")} / {String(sections.length).padStart(2, "0")}
            </p>
            <h2 className="display d-md mt-3">{sections[sec].title}</h2>
            <div className="mt-10 space-y-10">
              {sec === 0 && (
                <>
                  <div className="grid gap-8 sm:grid-cols-2">
                    {txt("company", T(lang, "Company name", "اسم الشركة"))}
                    {txt("websiteUrl", T(lang, "Website / Instagram", "الموقع / إنستجرام"), false, true)}
                    {txt("industry", T(lang, "Industry", "القطاع"))}
                    {txt("size", T(lang, "Team size", "حجم الفريق"))}
                  </div>
                  {txt("offer", T(lang, "What do you sell, and to whom?", "بتبيع إيه، ولمين؟"), true)}
                </>
              )}
              {sec === 1 && (
                <>
                  <div>
                    <p className="mono mb-4 text-[var(--muted)]">{T(lang, "Main goals", "الأهداف الأساسية")}</p>
                    <Choice lang={lang} multi opts={GOALS} value={(b.goals as string[]) ?? []} onChange={(v) => set("goals", v)} />
                  </div>
                  {txt("challenge", T(lang, "What's the challenge right now?", "إيه التحدي دلوقتي؟"), true)}
                  {txt("success", T(lang, "What does success look like in 12 months?", "النجاح شكله إيه بعد 12 شهر؟"), true)}
                </>
              )}
              {sec === 2 && (
                <>
                  {txt("audience", T(lang, "Describe your ideal customer", "اوصف العميل المثالي"), true)}
                  <div>
                    <p className="mono mb-4 text-[var(--muted)]">{T(lang, "Markets", "الأسواق")}</p>
                    <Choice lang={lang} multi opts={MARKETS} value={(b.markets as string[]) ?? []} onChange={(v) => set("markets", v)} />
                  </div>
                  <div>
                    <p className="mono mb-4 text-[var(--muted)]">{T(lang, "Languages", "اللغات")}</p>
                    <Choice lang={lang} cols={3} opts={[{ v: "ar", en: "Arabic", ar: "عربي" }, { v: "en", en: "English", ar: "إنجليزي" }, { v: "both", en: "Both", ar: "الاتنين" }]} value={s("language")} onChange={(v) => set("language", v)} />
                  </div>
                </>
              )}
              {sec === 3 && (
                <>
                  <div>
                    <p className="mono mb-4 text-[var(--muted)]">{T(lang, "Services needed", "الخدمات المطلوبة")}</p>
                    <Choice lang={lang} multi opts={services} value={(b.services as string[]) ?? []} onChange={(v) => set("services", v)} />
                  </div>
                  <div>
                    <p className="mono mb-4 text-[var(--muted)]">{T(lang, "What do you already have?", "عندك إيه بالفعل؟")}</p>
                    <Choice lang={lang} multi cols={3} opts={ASSETS} value={(b.assets as string[]) ?? []} onChange={(v) => set("assets", v)} />
                  </div>
                  {txt("links", T(lang, "Links to existing material", "روابط للمواد الحالية"), true, true)}
                </>
              )}
              {sec === 4 && (
                <>
                  {txt("competitors", T(lang, "Main competitors", "أهم المنافسين"), true)}
                  {txt("admire", T(lang, "Brands you admire (any industry)", "علامات بتعجبك (أي مجال)"), true)}
                  <div className="card space-y-7 p-6">
                    <p className="mono text-[var(--muted)]">{T(lang, "Tone of voice", "نبرة العلامة")}</p>
                    {slider("bold", T(lang, "Calm", "هادية"), T(lang, "Bold", "جريئة"))}
                    {slider("modern", T(lang, "Classic", "كلاسيك"), T(lang, "Modern", "مودرن"))}
                    {slider("serious", T(lang, "Playful", "مرحة"), T(lang, "Serious", "رسمية"))}
                  </div>
                </>
              )}
              {sec === 5 && (
                <>
                  <div className="grid gap-8 sm:grid-cols-2">
                    <Field label={T(lang, "Budget range (EGP)", "الميزانية (جنيه)")}>
                      <select className="field" value={s("budget")} onChange={(e) => set("budget", e.target.value)}>
                        <option value="">—</option>
                        <option value="<50k">{T(lang, "Under 50k", "أقل من 50 ألف")}</option>
                        <option value="50-150k">50k – 150k</option>
                        <option value="150-500k">150k – 500k</option>
                        <option value="500k+">500k+</option>
                        <option value="unsure">{T(lang, "Help me decide", "ساعدوني أحدد")}</option>
                      </select>
                    </Field>
                    <Field label={T(lang, "Ideal start", "ميعاد البدء")}>
                      <select className="field" value={s("timeline")} onChange={(e) => set("timeline", e.target.value)}>
                        <option value="">—</option>
                        <option value="asap">{T(lang, "As soon as possible", "في أسرع وقت")}</option>
                        <option value="1m">{T(lang, "Within a month", "خلال شهر")}</option>
                        <option value="3m">{T(lang, "Within 3 months", "خلال 3 شهور")}</option>
                        <option value="flex">{T(lang, "Flexible", "مرن")}</option>
                      </select>
                    </Field>
                    {txt("decision", T(lang, "Who signs off?", "مين صاحب القرار؟"))}
                    {txt("name", T(lang, "Your name *", "اسمك *"))}
                    {txt("email", T(lang, "Work email *", "إيميل العمل *"), false, true)}
                    {txt("phone", T(lang, "Phone / WhatsApp", "الموبايل / واتساب"), false, true)}
                  </div>
                </>
              )}
            </div>
            <div className="mt-12 flex items-center justify-between">
              <button type="button" onClick={() => setSec((x) => Math.max(0, x - 1))} className={`btn btn-ghost ${sec === 0 ? "invisible" : ""}`}>
                {T(lang, "Back", "رجوع")}
              </button>
              {sec < sections.length - 1 ? (
                <button type="button" onClick={() => setSec((x) => x + 1)} className="btn btn-primary">
                  {T(lang, "Next section", "القسم التالي")} <span className="arrow">→</span>
                </button>
              ) : (
                <button type="button" onClick={() => setReview(true)} className="btn btn-primary">
                  {T(lang, "Review brief", "مراجعة البريف")} <span className="arrow">→</span>
                </button>
              )}
            </div>
          </>
        )}

        {review && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="display d-md">{T(lang, "Your brief", "البريف بتاعك")}</h2>
              <button type="button" onClick={() => window.print()} className="btn btn-ghost h-10 px-4 text-sm">
                {T(lang, "Print / save PDF", "اطبع / احفظ PDF")}
              </button>
            </div>
            <div className="card mt-8 divide-y divide-[var(--line)] p-2" id="brief-doc">
              {[
                [T(lang, "Company", "الشركة"), [s("company"), s("industry"), s("size"), s("websiteUrl")].filter(Boolean).join(" · ")],
                [T(lang, "Offer", "النشاط"), s("offer")],
                [T(lang, "Goals", "الأهداف"), ((b.goals as string[]) ?? []).map((v) => labelOf(GOALS, v)).join("، ")],
                [T(lang, "Challenge", "التحدي"), s("challenge")],
                [T(lang, "Success in 12 months", "النجاح بعد 12 شهر"), s("success")],
                [T(lang, "Audience", "الجمهور"), s("audience")],
                [T(lang, "Markets", "الأسواق"), ((b.markets as string[]) ?? []).map((v) => labelOf(MARKETS, v)).join("، ")],
                [T(lang, "Services", "الخدمات"), ((b.services as string[]) ?? []).map((v) => labelOf(services, v)).join("، ")],
                [T(lang, "Existing assets", "المتاح حاليًا"), ((b.assets as string[]) ?? []).map((v) => labelOf(ASSETS, v)).join("، ")],
                [T(lang, "Competitors", "المنافسين"), s("competitors")],
                [T(lang, "Brands admired", "علامات ملهمة"), s("admire")],
                [T(lang, "Budget · timing", "الميزانية · الوقت"), [s("budget"), s("timeline")].filter(Boolean).join(" · ")],
                [T(lang, "Contact", "التواصل"), [s("name"), s("email"), s("phone")].filter(Boolean).join(" · ")],
              ].map(([k, v]) => (
                <div key={k} className="grid gap-2 p-4 sm:grid-cols-3">
                  <span className="mono text-[var(--muted)]">{k}</span>
                  <span className={`sm:col-span-2 ${v ? "" : "text-[var(--muted)]"}`}>{v || "—"}</span>
                </div>
              ))}
            </div>
            {!canSend && <p className="mt-6 text-sm text-[var(--muted)]">{T(lang, "Add your name and email in the last section to send.", "ضيف اسمك وإيميلك في آخر قسم عشان تبعت.")}</p>}
            {state === "error" && <p className="mt-6 text-sm text-red-400">{T(lang, "Something went wrong. Please try again.", "حصلت مشكلة. جرّب تاني.")}</p>}
            <div className="mt-10 flex justify-end">
              <button type="button" disabled={!canSend || state === "sending"} onClick={submit} className="btn btn-primary h-14 px-8 disabled:opacity-40">
                {state === "sending" ? T(lang, "Sending…", "جاري الإرسال…") : T(lang, "Send brief to Planet", "ابعت البريف لبلانيت")} <span className="arrow">→</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ===========================================================================
   Contact form
   ========================================================================= */

export function ContactForm({ lang }: { lang: Lang }) {
  const [c, setC] = useState({ name: "", email: "", phone: "", company: "", topic: "new", message: "", website: "" });
  const [state, setState] = useState<"idle" | "sending" | "error">("idle");
  const [done, setDone] = useState("");
  const topics: Opt[] = [
    { v: "new", en: "New project", ar: "مشروع جديد" },
    { v: "erp", en: "ERP / system", ar: "نظام ERP" },
    { v: "partner", en: "Partnership", ar: "شراكة" },
    { v: "careers", en: "Careers", ar: "وظائف" },
    { v: "other", en: "Other", ar: "أخرى" },
  ];
  const ok = c.name.length > 1 && /.+@.+\..+/.test(c.email) && c.message.length > 3;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ok) return;
    setState("sending");
    try {
      setDone(await sendLead({ kind: "contact", lang, name: c.name, email: c.email, phone: c.phone, company: c.company, website: c.website, data: { topic: c.topic, message: c.message } }));
    } catch {
      setState("error");
    }
  };
  if (done) return <Success lang={lang} id={done} title={T(lang, "Message sent.", "الرسالة وصلت.")} />;
  return (
    <form onSubmit={submit} className="space-y-8">
      <div className="flex flex-wrap gap-2">
        {topics.map((o) => (
          <button type="button" key={o.v} onClick={() => setC({ ...c, topic: o.v })} className={`chip h-10 px-4 text-sm ${c.topic === o.v ? "!border-transparent bg-[var(--color-mint)] !text-black" : ""}`}>
            {T(lang, o.en, o.ar)}
          </button>
        ))}
      </div>
      <div className="grid gap-8 sm:grid-cols-2">
        <Field label={T(lang, "Name *", "الاسم *")}>
          <input className="field" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} autoComplete="name" />
        </Field>
        <Field label={T(lang, "Email *", "الإيميل *")}>
          <input className="field" type="email" dir="ltr" value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} autoComplete="email" />
        </Field>
        <Field label={T(lang, "Phone", "الموبايل")}>
          <input className="field" type="tel" dir="ltr" value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} autoComplete="tel" />
        </Field>
        <Field label={T(lang, "Company", "الشركة")}>
          <input className="field" value={c.company} onChange={(e) => setC({ ...c, company: e.target.value })} autoComplete="organization" />
        </Field>
      </div>
      <Field label={T(lang, "Message *", "رسالتك *")}>
        <textarea className="field" value={c.message} onChange={(e) => setC({ ...c, message: e.target.value })} />
      </Field>
      <input tabIndex={-1} aria-hidden className="hidden" value={c.website} onChange={(e) => setC({ ...c, website: e.target.value })} />
      {state === "error" && <p className="text-sm text-red-400">{T(lang, "Something went wrong. Please try WhatsApp.", "حصلت مشكلة. جرّب واتساب.")}</p>}
      <button type="submit" disabled={!ok || state === "sending"} className="btn btn-primary h-14 px-8 disabled:opacity-40">
        {state === "sending" ? T(lang, "Sending…", "جاري الإرسال…") : T(lang, "Send message", "ابعت الرسالة")} <span className="arrow">→</span>
      </button>
    </form>
  );
}
