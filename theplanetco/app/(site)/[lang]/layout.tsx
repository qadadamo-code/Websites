import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { notFound } from "next/navigation";
import "../site.css";

import { LANGS, t, type Lang } from "@/content/v2/types";
import { getSettings } from "@/lib/cms";
import { MotionProvider } from "@/components/v2/motion";
import { Header } from "@/components/v2/header";
import { Footer } from "@/components/v2/footer";

const armstrong = localFont({
  src: [
    { path: "../../../public/fonts/armstrong-extrabold.woff2", weight: "800", style: "normal" },
    { path: "../../../public/fonts/armstrong-regular.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-armstrong",
  display: "swap",
});

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://theplanetco.com").replace(/\/+$/, "");

export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = (await params) as { lang: Lang };
  const s = await getSettings();
  const title = t(s.seoTitle, lang);
  return {
    metadataBase: new URL(SITE),
    title: { default: title, template: `%s — ${lang === "ar" ? "بلانيت" : "Planet"}` },
    description: t(s.seoDescription, lang),
    applicationName: "Planet Creative Marketing",
    openGraph: { type: "website", siteName: "Planet Creative Marketing", locale: lang === "ar" ? "ar_EG" : "en_GB", title, description: t(s.seoDescription, lang) },
    twitter: { card: "summary_large_image" },
    robots: { index: true, follow: true },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#05070d" },
    { media: "(prefers-color-scheme: light)", color: "#f4f5f0" },
  ],
};

/* Runs before paint: JS flag + saved theme, so there is no flash. */
const boot = `(function(){var d=document.documentElement;d.classList.add('js');try{var t=localStorage.getItem('planet-theme');d.dataset.theme=t==='day'?'day':'night';}catch(e){d.dataset.theme='night';}})();`;

export default async function SiteRoot({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang: raw } = await params;
  if (!LANGS.includes(raw as Lang)) notFound();
  const lang = raw as Lang;
  const s = await getSettings();
  const org = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Planet Creative Marketing",
    alternateName: "بلانيت كرييتيف ماركتينج",
    url: SITE,
    logo: `${SITE}/planet-logo.png`,
    email: s.email,
    telephone: s.phone,
    address: { "@type": "PostalAddress", addressLocality: "New Cairo", addressCountry: "EG" },
    sameAs: [s.instagram, s.linkedin, s.facebook, s.youtube].filter(Boolean),
  };

  return (
    <html
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      data-theme="night"
      className={armstrong.variable}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
        <link rel="alternate" hrefLang="en" href={SITE} />
        <link rel="alternate" hrefLang="ar" href={`${SITE}/ar`} />
      </head>
      <body>
        <a href="#main" className="skip-link">
          {lang === "ar" ? "انتقل للمحتوى" : "Skip to content"}
        </a>
        <MotionProvider>
          <Header lang={lang} />
          <main id="main">{children}</main>
          <Footer lang={lang} s={s} />
        </MotionProvider>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(org) }} />
        <noscript>
          <style>{`[data-reveal]{opacity:1!important}`}</style>
        </noscript>
      </body>
    </html>
  );
}
