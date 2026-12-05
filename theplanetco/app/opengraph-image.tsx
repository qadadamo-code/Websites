import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { site } from "@/content/site";

export const alt = `${site.name} — ${site.descriptor}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Social sharing card — Void ground, one Signal glow, real Armstrong Extrabold.
 * The font is read from /fonts (outside /public) so it is embedded in the
 * image without also being served as a static file. It lives in its own
 * top-level folder rather than in /assets, which holds working material that
 * is not part of a deployment.
 */
export default async function OpengraphImage() {
  const armstrong = await readFile(
    join(process.cwd(), "fonts/Armstrong-Extrabold.otf"),
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#06091A",
          padding: 72,
          position: "relative",
          fontFamily: "Armstrong",
        }}
      >
        {/* The one glow */}
        <div
          style={{
            position: "absolute",
            width: 760,
            height: 760,
            right: -200,
            top: -180,
            borderRadius: 999,
            background:
              "radial-gradient(circle, rgba(57,134,211,0.42) 0%, rgba(57,134,211,0.12) 40%, rgba(6,9,26,0) 70%)",
          }}
        />

        <div style={{ display: "flex", alignItems: "baseline" }}>
          <span style={{ fontSize: 36, color: "#FFFFFF", letterSpacing: "0.02em" }}>
            PLANET
          </span>
          <span style={{ fontSize: 36, color: "#3986D3" }}>.</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontSize: 76,
              color: "#6E7BA6",
              letterSpacing: "0.02em",
              lineHeight: 1.02,
            }}
          >
            WE DON&rsquo;T JUST
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 76,
              color: "#FFFFFF",
              letterSpacing: "0.02em",
              lineHeight: 1.02,
            }}
          >
            MARKET.
          </div>
          <div style={{ display: "flex", marginTop: 26, fontSize: 32, color: "#9CCAF9" }}>
            we multiply impact.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 19,
            color: "#8B93B8",
            letterSpacing: "0.16em",
            borderTop: "1px solid rgba(85,94,174,0.28)",
            paddingTop: 26,
          }}
        >
          <span>{site.descriptor.toUpperCase()}</span>
          <span>{site.base.coordinates}</span>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [{ name: "Armstrong", data: armstrong, style: "normal", weight: 800 }],
    },
  );
}
