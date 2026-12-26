import type { Metadata } from "next";
import type { Lang } from "@/content/v2/types";
import { LegalDoc, legalMeta } from "@/components/v2/legal";

export async function generateMetadata(): Promise<Metadata> {
  return legalMeta("privacy-policy");
}
export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <LegalDoc slug="privacy-policy" lang={(await params).lang as Lang} />;
}
