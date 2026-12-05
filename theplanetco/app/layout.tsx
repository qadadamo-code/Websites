import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Montserrat, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

import { site } from "@/content/site";
import { organizationSchema } from "@/lib/schema";
import { JsonLd } from "@/components/ui/json-ld";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { ChatWidget } from "@/components/ui/chat-widget";
import { SiteChrome } from "@/components/layout/site-chrome";
import { PreviewBanner } from "@/components/layout/preview-banner";
import { HalftoneTrail } from "@/components/ui/halftone-trail";

/* --- Display voices — Planet's supplied font files -------------------------- */

const armstrong = localFont({
  src: [
    { path: "../public/fonts/armstrong-extrabold.woff2", weight: "800", style: "normal" },
    { path: "../public/fonts/armstrong-regular.woff2", weight: "400", style: "normal" },
    { path: "../public/fonts/armstrong-oblique.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-armstrong",
  display: "swap",
  preload: true,
});

/**
 * Atelier has no `. , ! & ( ) - '` glyphs. Armstrong is declared after it in
 * the `--font-personality` stack so punctuation falls back rather than
 * dropping — which matters because every Planet headline ends with a period.
 */
const atelier = localFont({
  src: [{ path: "../public/fonts/atelier.woff2", weight: "400", style: "normal" }],
  variable: "--font-atelier",
  display: "swap",
  preload: true,
});

/* --- Body & instrument voices ---------------------------------------------- */

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-montserrat",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name} — ${site.descriptor}`,
    template: `%s — ${site.name}`,
  },
  description: site.description,
  applicationName: site.name,
  keywords: [
    "creative marketing agency",
    "branding Egypt",
    "marketing agency New Cairo",
    "brand strategy MENA",
    "social media agency Cairo",
  ],
  authors: [{ name: site.legalName, url: site.url }],
  creator: site.legalName,
  alternates: { canonical: site.url },
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: "en_GB",
    url: site.url,
    title: `${site.name} — ${site.descriptor}`,
    description: site.description,
  },
  twitter: { card: "summary_large_image" },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
};

export const viewport: Viewport = {
  themeColor: "#06091A",
  colorScheme: "dark",
};

/**
 * Marks JS as available before first paint. Scroll reveals only hide content
 * when this class is present, so the site is fully readable without JS.
 */
const jsFlag = `document.documentElement.classList.add('js')`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${armstrong.variable} ${atelier.variable} ${montserrat.variable} ${plexMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: jsFlag }} />
      </head>
      <body>
        {/* Everything the public site wears. `/admin` renders inside this
            same root layout, so the chrome is suppressed there. */}
        <SiteChrome>
          <a href="#main" className="skip-link">
            Skip to content
          </a>

          <Navbar />
        </SiteChrome>

        <main id="main">{children}</main>

        <SiteChrome>
          <Footer />

          {/* Site-wide assistant. Talks only to /api/chat, so no provider key
              ever reaches the browser. */}
          <ChatWidget />

          {/* Cursor trail. Sits above the page but below the nav and the chat
              panel, and is pointer-events-none, so nothing it covers stops
              responding. Renders nothing on touch or under reduced motion. */}
          <HalftoneTrail />

          {/* Only ever visible while the owner is previewing drafts. */}
          <PreviewBanner />
        </SiteChrome>

        <JsonLd data={organizationSchema()} />
      </body>
    </html>
  );
}
