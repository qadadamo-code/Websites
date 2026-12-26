export const dynamic = "force-static";
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

/**
 * Favicon — Planet's `P.` mark on the Void ground.
 *
 * Uses the real logo artwork rather than setting the letter in Armstrong, so
 * the tab icon matches the mark in the nav. The light variant is already keyed
 * to transparency with the accent dot lifted to Signal, which is what reads at
 * 16px against a dark square.
 */
export default async function Icon() {
  const mark = await readFile(join(process.cwd(), "public/planet-mark-light.png"));
  const src = `data:image/png;base64,${mark.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#06091A",
          padding: 9,
        }}
      >
        <img src={src} alt="" width={46} height={30} style={{ objectFit: "contain" }} />
      </div>
    ),
    size,
  );
}
