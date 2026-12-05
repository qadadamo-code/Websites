import { getSettings } from "@/lib/cms";
import { SETTINGS_FIELDS } from "@/lib/cms/schema";
import { CmsForm } from "@/components/admin/cms-form";
import { saveSettings } from "../content/actions";

export const metadata = { title: "Site settings" };
export const dynamic = "force-dynamic";

export default async function SiteSettings() {
  const s = await getSettings();
  return (
    <div className="pb-16">
      <h1 className="text-2xl font-semibold text-slate-900">Site settings</h1>
      <p className="mb-2 mt-1 text-sm text-slate-500">Headline, numbers, contact details and SEO for both languages.</p>
      <CmsForm fields={SETTINGS_FIELDS} initial={s as unknown as Record<string, unknown>} save={saveSettings} backHref="/admin/content" previewHref="/" />
    </div>
  );
}
