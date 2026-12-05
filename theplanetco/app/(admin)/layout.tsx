import type { Metadata } from "next";
import "../(site)/fonts.css";
import "../globals.css";


export const metadata: Metadata = {
  title: { default: "Planet admin", template: "%s — Planet admin" },
  robots: { index: false, follow: false },
};

/** Root layout for /admin only. The public site has its own root in app/(site)/[lang]. */
export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="admin-root" style={{ fontFamily: "'Montserrat', 'IBM Plex Sans Arabic', system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
