import Link from "next/link";
import type { Lang } from "@/content/v2/types";
import { t, lines } from "@/content/v2/types";
import { dict, href } from "@/content/v2/dict";
import { getCapabilities, getClients, getClips, getFaqs, getPillars, getProjects, getSettings, getSteps, getSystems, getTeam, getWebsites } from "@/lib/cms";
import { SkinHero } from "@/components/v4/hero";
import { CrmClients, CrmTeam, CrmUpdates, CrmWorks } from "@/components/v4/crm";
import { getFeed } from "@/lib/crm";
import { Imagined } from "@/components/v4/imagined";
import { DrawLine, DriftColumns, HorizontalTrack, Manifesto, ShowreelExpand, StackCards } from "@/components/v2/sections/scroll";
import { SystemsShowcase } from "@/components/v2/sections/systems";
import { Arrow, CapabilityPanel, CtaBand, FaqList, LogoMarquee, LogoTile, SectionHead, TeamCard, WebCard } from "@/components/v2/blocks";
import { InViewVideo } from "@/components/v2/bits";
import { Words } from "@/components/v2/motion";


export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang: l } = await params;
  const lang = l as Lang;
  const d = dict(lang);
  const [s, caps, projects, systems, websites, team, clients, clips, steps, pillars, faqs] = await Promise.all([
    getSettings(),
    getCapabilities(),
    getProjects(),
    getSystems(),
    getWebsites(),
    getTeam(),
    getClients(),
    getClips(),
    getSteps(),
    getPillars(),
    getFaqs(),
  ]);
  const feed = await getFeed();

  const featured = projects.filter((p) => p.featured).slice(0, 6);
  const stats = lines(s.stats, lang).map((x) => x.split("|") as [string, string]);
  const westeros = projects.find((p) => p.slug === "westeros");
  const heroCards = [
    { src: westeros?.gallery[3] ?? projects[0]?.cover ?? "", label: lang === "ar" ? "سوشيال ميديا" : "Social media", kind: "social" as const },
    { src: websites[0]?.shot ?? "", label: lang === "ar" ? "المواقع" : "Websites", kind: "web" as const },
    { src: websites[1]?.shot ?? "", label: lang === "ar" ? "الأنظمة" : "Platforms", kind: "web" as const },
  ];

  // Social wall: interleave every client's gallery into 5 columns
  const pool = projects.flatMap((p) => p.gallery.slice(0, 4).map((src) => ({ src, k: p.slug })));
  const mixed: string[] = [];
  for (let i = 0; i < 4; i++) projects.forEach((p) => p.gallery[i] && mixed.push(p.gallery[i]));
  const cols: string[][] = [[], [], [], [], []];
  (mixed.length ? mixed : pool.map((x) => x.src)).slice(0, 40).forEach((src, i) => cols[i % 5].push(src));

  const leaders = team.filter((m) => m.lead);
  const rest = team.filter((m) => !m.lead);
  const reelWords = d.sections.reelTitle.split(" ");
  const half = Math.ceil(reelWords.length / 2);

  return (
    <>
      <SkinHero lang={lang} eyebrow={t(s.heroEyebrow, lang)} title={t(s.heroTitle, lang)} lead={t(s.heroLead, lang)} words={lines(s.heroWords, lang)} stats={stats} cards={heroCards} posts={mixed.length ? mixed : pool.map((x) => x.src)} webs={websites} clips={clips} logos={clients} system={systems[0]} />

      {/* Clients marquee */}
      <section className="border-y border-[var(--line)] py-10">
        <LogoMarquee logos={clients.slice(0, 20)} />
      </section>

      <ShowreelExpand src={s.showreel} poster={s.showreelPoster} left={reelWords.slice(0, half).join(" ")} right={reelWords.slice(half).join(" ")} label={d.sections.reel} />

      <Manifesto eyebrow={lang === "ar" ? "إحنا مين" : "Who we are"} text={t(s.manifesto, lang)} />

      {/* Capabilities — horizontal */}
      <HorizontalTrack
        lang={lang}
        head={
          <SectionHead
            eyebrow={d.sections.capabilities}
            title={d.sections.capabilitiesTitle}
            action={
              <Link href={href(lang, "/services")} className="btn btn-ghost">
                {d.allServices} <Arrow />
              </Link>
            }
          />
        }
      >
        {caps.map((c, i) => (
          <CapabilityPanel key={c.slug} c={c} i={i} lang={lang} />
        ))}
      </HorizontalTrack>

      {/* Selected work — stacking cards */}
      <section className="section pb-0">
        <div className="wrap">
          <SectionHead
            eyebrow={d.sections.work}
            title={d.sections.workTitle}
            action={
              <Link href={href(lang, "/work")} className="btn btn-ghost">
                {d.allWork} <Arrow />
              </Link>
            }
          />
        </div>
        <div className="wrap mt-16">
          <StackCards>
            {featured.map((p, i) => (
              <div key={p.slug} data-stack-card className="sticky pb-6" style={{ top: `calc(90px + ${i * 14}px)` }}>
                <Link href={href(lang, `/work/${p.slug}`)} data-stack-inner className="group relative grid min-h-[78vh] origin-top overflow-hidden rounded-[30px] border border-[var(--line-2)] bg-[var(--bg-2)] lg:grid-cols-12" style={{ boxShadow: "var(--shadow)" }}>
                  <div className="pointer-events-none absolute -end-40 -top-40 h-[500px] w-[500px] rounded-full opacity-40 blur-[100px]" style={{ background: p.accent || "#92C5B4" }} />
                  <div className="relative flex flex-col justify-between p-8 md:p-12 lg:col-span-5">
                    <div>
                      <span className="mono text-[var(--muted)]" dir="ltr">
                        {String(i + 1).padStart(2, "0")} — {String(featured.length).padStart(2, "0")}
                      </span>
                      <span className="logo-mask mt-10 block h-16 w-40 text-[var(--fg)]" style={{ ["--src" as string]: `url(${p.logo})`, maskPosition: lang === "ar" ? "right center" : "left center", WebkitMaskPosition: lang === "ar" ? "right center" : "left center" }} />
                      <h3 className="display d-md mt-8">{lang === "ar" ? p.clientAr : p.client}</h3>
                      <p className="mt-2 text-[var(--muted)]">
                        {t(p.industry, lang)} · {t(p.location, lang)}
                      </p>
                      <p className="mt-6 max-w-md text-[var(--fg-2)]">{t(p.summary, lang)}</p>
                    </div>
                    <div className="mt-10 flex flex-wrap items-center gap-2">
                      {p.disciplines.map((x) => (
                        <span key={x} className="chip">
                          {d.disciplineNames[x]}
                        </span>
                      ))}
                      <span className="btn btn-primary ms-auto h-11 px-5 text-sm">
                        {d.viewCase} <Arrow />
                      </span>
                    </div>
                  </div>
                  <div className="relative min-h-[46vh] overflow-hidden lg:col-span-7">
                    <div className="absolute inset-0 grid grid-cols-3 gap-3 p-3 md:p-5" dir="ltr">
                      {[0, 1, 2].map((col) => (
                        <div key={col} className={`flex flex-col gap-3 ${col === 1 ? "-mt-16" : col === 2 ? "mt-10" : ""}`}>
                          {p.gallery.slice(col * 2, col * 2 + 3).map((src) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img key={src} src={src} alt="" loading="lazy" className="w-full rounded-[16px] object-cover transition-transform duration-[1.4s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.03]" style={{ aspectRatio: "4/5" }} />
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                </Link>
              </div>
            ))}
          </StackCards>
        </div>
      </section>

      {/* Systems */}
      <section className="section relative overflow-hidden">
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-40" aria-hidden />
        <div className="wrap relative">
          <SectionHead
            eyebrow={d.sections.systems}
            title={d.sections.systemsTitle}
            action={
              <Link href={href(lang, "/systems")} className="btn btn-ghost">
                {d.learnMore} <Arrow />
              </Link>
            }
          />
          <div className="mt-16" data-reveal="up">
            <SystemsShowcase items={systems} lang={lang} />
          </div>
        </div>
      </section>

      {/* Web & apps */}
      <section className="section border-t border-[var(--line)]">
        <div className="wrap">
          <SectionHead
            eyebrow={d.sections.web}
            title={d.sections.webTitle}
            action={
              <Link href={href(lang, "/work?d=web")} className="btn btn-ghost">
                {d.allWork} <Arrow />
              </Link>
            }
          />
          <p className="mono mt-6 text-[var(--muted)]" data-reveal="fade">
            {lang === "ar" ? "مرّر على أي موقع عشان تشوف الصفحة كاملة" : "Hover a site to scroll the full page"}
          </p>
          <div className="mt-12 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3" data-reveal="stagger">
            {websites.slice(0, 9).map((w, i) => (
              <div key={w.slug} className={i % 3 === 1 ? "lg:translate-y-16" : ""}>
                <WebCard w={w} lang={lang} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Social wall */}
      <section className="relative mt-16 overflow-hidden">
        <DriftColumns columns={cols} />
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="pointer-events-auto mx-6 max-w-2xl rounded-[28px] border border-[var(--line-2)] p-10 text-center shadow-[var(--shadow)] backdrop-blur-xl md:p-14" style={{ background: "color-mix(in oklab, var(--bg) 84%, transparent)" }}>
            <p className="eyebrow justify-center">{d.sections.social}</p>
            <h2 className="display d-md mt-5">{d.sections.socialTitle}</h2>
            <p className="mt-5 text-[var(--fg-2)]">
              {lang === "ar" ? `${projects.length} علامة تجارية، تقويم محتوى كل شهر، تصميم وكتابة ونشر من فريقنا.` : `${projects.length} brands, a content calendar every month — designed, written and published by our team.`}
            </p>
            <Link href={href(lang, "/work?d=social")} className="btn btn-primary mt-8">
              {d.seeWork} <Arrow />
            </Link>
          </div>
        </div>
      </section>

      {/* Film & motion */}
      <section className="section">
        <div className="wrap">
          <SectionHead eyebrow={d.sections.film} title={d.sections.filmTitle} />
        </div>
        <div className="no-scrollbar mt-14 flex gap-4 overflow-x-auto px-[clamp(1.25rem,4vw,3.5rem)] pb-4" data-reveal="stagger">
          {clips.map((c) => (
            <figure key={c.slug} className="group relative w-[min(62vw,260px)] shrink-0" data-item>
              <div className="relative aspect-[9/16] overflow-hidden rounded-[20px] border border-[var(--line)] bg-[var(--bg-2)]">
                <InViewVideo src={c.video} poster={c.poster} className="h-full w-full object-cover transition-transform duration-[1.2s] group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                <figcaption className="absolute inset-x-4 bottom-4 text-white">
                  <p className="text-sm font-semibold">{t(c.title, lang)}</p>
                  <p className="text-xs text-white/70">{c.client}</p>
                </figcaption>
              </div>
            </figure>
          ))}
        </div>
      </section>

      {/* Our work, visualised in the world (Nano Banana 2) */}
      <section className="section border-t border-[var(--line)]">
        <div className="wrap">
          <SectionHead eyebrow={lang === "ar" ? "تخيّل شغلنا حواليك" : "Imagine it out there"} title={lang === "ar" ? "تصاميم حقيقية لعملائنا، متخيّلة في كل مكان." : "Real client designs, imagined everywhere."} lead={lang === "ar" ? "تصوّرات بصرية لشغلنا الحقيقي على بيلبوردات وشاشات ومحلات، علشان تشوف علامتك ممكن تعيش فين." : "Visualisations of our real work on billboards, screens and storefronts, to show where your brand could live."} />
        </div>
        <Imagined lang={lang} />
      </section>

      {/* Latest studio work, live from Planet CRM */}
      <section className="section border-t border-[var(--line)]">
        <div className="wrap">
          <SectionHead eyebrow={lang === "ar" ? "من الاستوديو الآن" : "Fresh from the studio"} title={lang === "ar" ? "أحدث شغلنا لعملائنا، أول بأول." : "Our latest client work, as it ships."} lead={lang === "ar" ? "تصاميم وفيديوهات طالعة من فريقنا هذا الأسبوع، تتحدّث تلقائياً من نظامنا الداخلي." : "Designs and films from our team this week, updated automatically from our own system."} />
        </div>
        <CrmWorks initial={feed} />
      </section>

      {/* Clients wall */}
      <section className="section border-t border-[var(--line)]">
        <div className="wrap">
          <SectionHead eyebrow={d.sections.clients} title={d.sections.clientsTitle} lead={lang === "ar" ? "من مطاعم ومشروبات، لرعاية صحية وعقارات وأمن وخدمات قانونية — في مصر والخليج وتركيا والسويد." : "From restaurants and beverages to healthcare, real estate, security and legal services — across Egypt, the Gulf, Türkiye and Sweden."} />
          {feed.clients.length ? <CrmClients initial={feed} /> : (
          <div className="mt-16 grid grid-cols-2 border-s border-t border-[var(--line)] sm:grid-cols-4 lg:grid-cols-6 [&>*]:border-b [&>*]:border-e" data-reveal="stagger">
            {clients.slice(0, 36).map((c) => (
              <div key={c.slug} data-item>
                <LogoTile c={c} lang={lang} />
              </div>
            ))}
          </div>)}
        </div>
      </section>

      {/* What's new in Planet CRM */}
      <section className="section border-t border-[var(--line)]">
        <div className="wrap">
          <SectionHead eyebrow={lang === "ar" ? "جديدنا" : "What's new"} title={lang === "ar" ? "نظامنا بيتطوّر كل يوم." : "Our own system ships every day."} lead={lang === "ar" ? "آخر ما أضفناه على Planet CRM، النظام اللي بنشغّل عليه الوكالة وعملاءنا." : "The latest additions to Planet CRM, the platform we run the agency and our clients on."} />
          <CrmUpdates initial={feed} lang={lang} />
        </div>
      </section>

      {/* Process */}
      <section className="section">
        <div className="wrap">
          <SectionHead eyebrow={d.sections.process} title={d.sections.processTitle} />
          <div className="relative mt-20">
            <DrawLine />
            <ol className="space-y-16">
              {steps.map((st, i) => (
                <li key={st.slug} className="relative grid gap-4 ps-10 md:grid-cols-4 md:ps-0" data-reveal="up">
                  <span className="absolute start-0 top-2 h-[15px] w-[15px] rounded-full border-2 border-[var(--color-mint)] bg-[var(--bg)] md:start-[calc(25%-7px)]" />
                  <div className="md:pe-12 md:text-end">
                    <span className="mono text-[var(--muted)]" dir="ltr">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <p className="mint mt-1 text-sm font-medium">{t(st.duration, lang)}</p>
                  </div>
                  <div className="md:col-span-3 md:ps-14">
                    <h3 className="display d-md">{t(st.title, lang)}</h3>
                    <p className="mt-3 max-w-xl text-[var(--fg-2)]">{t(st.body, lang)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="section border-t border-[var(--line)]">
        <div className="wrap">
          <SectionHead
            eyebrow={d.sections.team}
            title={d.sections.teamTitle}
            action={
              <Link href={href(lang, "/team")} className="btn btn-ghost">
                {d.meetTeam} <Arrow />
              </Link>
            }
          />
          {feed.team.length ? <CrmTeam initial={feed} lang={lang} /> : (
          <>
          <div className="mt-16 grid grid-cols-2 gap-5 lg:grid-cols-4" data-reveal="stagger">
            {leaders.map((m) => (
              <TeamCard key={m.slug} m={m} lang={lang} big />
            ))}
          </div>
          <div className="mt-10 grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-7" data-reveal="stagger">
            {rest.slice(0, 7).map((m) => (
              <TeamCard key={m.slug} m={m} lang={lang} />
            ))}
          </div>
          </>)}
        </div>
      </section>

      {/* Why Planet */}
      <section className="section border-t border-[var(--line)]">
        <div className="wrap">
          <SectionHead eyebrow={d.sections.why} title={d.sections.whyTitle} />
          <div className="mt-16 grid gap-px overflow-hidden rounded-[26px] border border-[var(--line)] bg-[var(--line)] md:grid-cols-2 lg:grid-cols-3" data-reveal="stagger">
            {pillars.map((p, i) => (
              <div key={p.slug} data-item className="group relative overflow-hidden bg-[var(--bg)] p-8 transition-colors duration-500 hover:bg-[var(--bg-2)] md:p-10">
                <div className="pointer-events-none absolute -end-20 -top-20 h-48 w-48 rounded-full opacity-0 blur-[60px] transition-opacity duration-700 group-hover:opacity-100" style={{ background: "var(--glow)" }} />
                <span className="mono text-[var(--muted)]" dir="ltr">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-8 text-xl font-semibold">{t(p.title, lang)}</h3>
                <p className="mt-3 text-[var(--fg-2)]">{t(p.body, lang)}</p>
              </div>
            ))}
          </div>
          <div className="mt-24 grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="eyebrow">{d.sections.faq}</p>
              <h2 className="display d-md mt-5">
                <Words text={lang === "ar" ? "اللي الشركات بتسأل عنه قبل ما تبدأ." : "What companies ask before they start."} />
              </h2>
            </div>
            <div className="lg:col-span-8">
              <FaqList items={faqs} lang={lang} />
            </div>
          </div>
        </div>
      </section>

      <CtaBand lang={lang} title={t(s.ctaTitle, lang)} lead={t(s.ctaLead, lang)} />
    </>
  );
}
