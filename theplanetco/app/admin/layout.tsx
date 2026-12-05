import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { signOut } from "./actions";
import { AdminNav, type NavItem } from "@/components/admin/admin-nav";

export const metadata: Metadata = {
  title: { default: "Planet admin", template: "%s — Planet admin" },
  robots: { index: false, follow: false },
};

/**
 * Admin shell.
 *
 * Deliberately plain: this is a tool, not a showcase, and it should stay
 * legible to someone who is not a designer. It shares nothing with the public
 * site's design system beyond Tailwind itself.
 *
 * Access is enforced in `middleware.ts` before this renders. The session read
 * here is only to show who is signed in.
 */

/* `ready` is what has an editor behind it. The rest are listed so the shape of
   the admin is visible, but not linked — see AdminNav. */
const NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard", ready: true },
  { href: "/admin/pages", label: "Pages", ready: true },
  { href: "/admin/projects", label: "Work", ready: true },
  { href: "/admin/media", label: "Media", ready: true },
  { href: "/admin/services", label: "Services", ready: false },
  { href: "/admin/posts", label: "Blog", ready: false },
  { href: "/admin/jobs", label: "Careers", ready: false },
  { href: "/admin/team", label: "Team", ready: false },
  { href: "/admin/clients", label: "Clients", ready: false },
  { href: "/admin/navigation", label: "Navigation", ready: false },
  { href: "/admin/settings", label: "Settings", ready: false },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  // The login page renders through this layout too, before a session exists.
  if (!session) return <>{children}</>;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <div className="mx-auto flex max-w-[100rem] gap-6 p-4 lg:p-6">
        <aside className="hidden w-56 shrink-0 lg:block">
          <div className="sticky top-6">
            <Link href="/admin" className="block px-3 py-2">
              <span className="text-sm font-semibold tracking-[0.18em] text-slate-500">PLANET</span>
              <span className="mt-0.5 block text-xs text-slate-400">Content admin</span>
            </Link>

            <AdminNav items={NAV} />

            <div className="mt-6 border-t border-slate-200 px-3 pt-4">
              <p className="truncate text-xs text-slate-500">{session.email}</p>
              <form action={signOut}>
                <button
                  type="submit"
                  className="mt-2 text-xs font-medium text-slate-500 underline underline-offset-4 hover:text-slate-900"
                >
                  Sign out
                </button>
              </form>
              <Link
                href="/"
                target="_blank"
                className="mt-3 block text-xs font-medium text-sky-700 hover:underline"
              >
                View site ↗
              </Link>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
