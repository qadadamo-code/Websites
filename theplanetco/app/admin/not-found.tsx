import { ButtonLink } from "@/components/admin/ui";

/**
 * Admin 404.
 *
 * Without this, a mistyped or not-yet-built admin URL drops you onto the
 * public site's 404 — marketing copy, site navigation, no way back to the
 * dashboard. This keeps you inside the admin and says what happened.
 */
export default function AdminNotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-start justify-center gap-4">
      <p className="text-xs font-semibold tracking-[0.18em] text-slate-400">NOT FOUND</p>
      <h1 className="text-2xl font-semibold text-slate-900">This admin page does not exist.</h1>
      <p className="max-w-lg text-sm text-slate-500">
        Either the address is wrong, or this section has not been built yet. The dashboard lists
        everything that is ready to edit.
      </p>
      <div className="flex gap-2">
        <ButtonLink href="/admin" variant="primary">
          Back to the dashboard
        </ButtonLink>
        <ButtonLink href="/admin/media">Media library</ButtonLink>
      </div>
    </div>
  );
}
