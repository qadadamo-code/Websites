"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { signOut } from "@/app/(admin)/admin/actions";
import { SESSION_HINT_COOKIE } from "@/lib/auth/cookies";

/**
 * The owner's way back to the dashboard, inside the existing menu.
 *
 * A visitor sees nothing — no login link, no hint that an admin exists. The
 * entries appear only once signed in, and the way in is to go to `/admin`
 * directly.
 *
 * Whether they show comes from a cookie that carries no authority (see
 * `SESSION_HINT_COOKIE`). Anyone can set it by hand; all that gets them is two
 * links that land on `/admin`, where the middleware and every server action
 * verify the real signed session. What is visible is never the lock.
 */
const subscribe = () => () => {};
const getSnapshot = () => document.cookie.split("; ").includes(`${SESSION_HINT_COOKIE}=1`);
// Rendered on the server for every visitor, so the static HTML says "signed out".
const getServerSnapshot = () => false;

export function OwnerMenu({
  onNavigate,
  className = "",
  linkClassName,
}: {
  onNavigate?: () => void;
  className?: string;
  linkClassName?: string;
}) {
  const signedIn = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const pathname = usePathname();

  const itemClass =
    linkClassName ??
    "rounded px-2 py-1.5 text-body-sm text-text-dim transition-colors duration-200 hover:bg-white/5 hover:text-white";

  // Nothing at all for a visitor.
  if (!signedIn) return null;

  return (
    <div className={`flex flex-wrap items-center gap-1 ${className}`.trim()}>
      <Link href="/admin" onClick={onNavigate} className={itemClass}>
        Admin dashboard
      </Link>
      <form action={signOut}>
        {/* Log out from the public site and stay where you were. */}
        <input type="hidden" name="redirectTo" value={pathname || "/"} />
        <button type="submit" onClick={onNavigate} className={itemClass}>
          Log out
        </button>
      </form>
    </div>
  );
}
