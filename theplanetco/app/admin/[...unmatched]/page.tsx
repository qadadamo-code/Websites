import { notFound } from "next/navigation";

/**
 * Catches admin addresses that match no editor.
 *
 * Next only renders a nested `not-found.tsx` when a route in that subtree calls
 * `notFound()`. An address matching no route at all falls through to the root
 * one instead — which is the public site's 404, complete with marketing copy
 * and no way back to the dashboard. This route exists so that never happens
 * inside the admin. More specific admin routes always win over it.
 */
export default function UnmatchedAdminRoute(): never {
  notFound();
}
