import { notFound } from "next/navigation";
import { getLegalDocument } from "@/content/legal";
import { buildMetadata } from "@/lib/seo";
import { LegalPage } from "@/components/sections/legal-page";

const doc = getLegalDocument("terms-and-conditions");

export const metadata = buildMetadata({
  title: doc?.title ?? "Legal",
  description: doc?.description ?? "",
  path: "/terms-and-conditions",
});

export default function Page() {
  if (!doc) notFound();
  return <LegalPage document={doc} />;
}
