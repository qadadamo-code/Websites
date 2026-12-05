import type { NextConfig } from "next";

/* Uploaded media served from a bucket lives on another domain, and Next
   refuses to optimise an image it has not been told to trust. Derived from the
   same variable the storage driver uses, so configuring the bucket is one
   change, not two. */
function mediaHost() {
  const source = process.env.S3_PUBLIC_URL || process.env.S3_ENDPOINT;
  if (!source) return [];
  try {
    const { protocol, hostname } = new URL(source);
    if (protocol !== "https:" && protocol !== "http:") return [];
    return [{ protocol: protocol.replace(":", "") as "http" | "https", hostname }];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: mediaHost(),
  },
  poweredByHeader: false,
  /* Lets a server build go to a side folder and be swapped in, so the live
     site keeps serving while it builds. Runtime always reads .next. */
  distDir: process.env.NEXT_DIST_DIR || ".next",
  /* The shared host caps processes and threads per account; LOW_RESOURCE_BUILD
     keeps the build to one worker and skips the type check (run it before
     uploading: npm run typecheck). */
  ...(process.env.LOW_RESOURCE_BUILD === "1"
    ? {
        typescript: { ignoreBuildErrors: true },
        experimental: { cpus: 1, workerThreads: false },
      }
    : {}),

  /* /insights was the section's original name. Permanent redirects keep any
     shared or indexed link working now that it is /blog. */
  async redirects() {
    return [
      { source: "/insights", destination: "/blog", permanent: true },
      { source: "/insights/:slug", destination: "/blog/:slug", permanent: true },
      /* This client was listed under the kunya on their mark, Abu Hamza, before
         Planet confirmed the account is Mohamed Adel. */
      { source: "/clients/abuhamza", destination: "/clients/mo-adel", permanent: true },
    ];
  },
};

export default nextConfig;
