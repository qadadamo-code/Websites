"use client";

import { usePathname } from "next/navigation";

/**
 * Hides the public site's furniture on admin routes.
 *
 * The admin lives under `/admin` inside the same root layout, so without this
 * it would inherit the site nav, footer, chat widget and cursor trail. Route
 * groups would also solve it, but that means relocating every public page —
 * a large, risky move for a purely cosmetic separation.
 *
 * A client boundary is needed because only the client knows the pathname;
 * children still render on the server and pass through untouched.
 */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return null;
  return <>{children}</>;
}
