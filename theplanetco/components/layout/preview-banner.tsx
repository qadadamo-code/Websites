"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

/**
 * "You are previewing drafts" bar.
 *
 * The check runs in the browser against a plain cookie rather than reading
 * Next's draft-mode cookie on the server, because reading a cookie in the root
 * layout would opt every page on the site out of static rendering — a real cost
 * to every visitor, to show a bar only the owner ever sees.
 *
 * The cookie is an external store, so it is read through
 * `useSyncExternalStore`: it is re-read on each render (navigation re-renders
 * this component through `usePathname`) and reports `false` on the server,
 * which is what an ordinary visitor sees.
 */
const subscribe = () => () => {};
const getSnapshot = () => document.cookie.split("; ").includes("planet_preview=1");
const getServerSnapshot = () => false;

export function PreviewBanner() {
  const previewing = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const pathname = usePathname();

  if (!previewing) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[200] flex flex-wrap items-center justify-center gap-3 bg-amber-400 px-4 py-2 text-center text-sm font-medium text-amber-950">
      <span>Preview — you can see drafts that are not published yet.</span>
      <a
        href={`/api/preview/off?path=${encodeURIComponent(pathname ?? "/")}`}
        className="rounded-md bg-amber-950 px-3 py-1 text-xs font-semibold text-amber-50"
      >
        Leave preview
      </a>
    </div>
  );
}
