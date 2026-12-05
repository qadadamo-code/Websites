/** The shape the admin passes around for one uploaded file. */
export interface AssetSummary {
  id: string;
  url: string;
  filename: string;
  mimeType: string;
  bytes: number;
  width: number | null;
  height: number | null;
  alt: string;
  archived?: boolean;
  createdAt?: string;
}

export const isVideo = (asset: { mimeType: string }) => asset.mimeType.startsWith("video/");

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
