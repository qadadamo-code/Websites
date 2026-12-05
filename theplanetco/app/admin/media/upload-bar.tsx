"use client";

import { useRouter } from "next/navigation";
import { UploadButton } from "@/components/admin/upload-button";

/** Upload from the page header; the list is a server component, so refresh it. */
export function MediaUploadBar() {
  const router = useRouter();
  return <UploadButton label="Upload files" onUploaded={() => router.refresh()} />;
}
