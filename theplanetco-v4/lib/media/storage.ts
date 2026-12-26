import "server-only";
import { createHash, createHmac } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Where uploaded files go.
 *
 * Two drivers behind one interface:
 *
 *  · **local** — writes into `public/uploads`. Zero setup, which is what makes
 *    the CMS usable the moment you clone the repo. Serverless hosts wipe the
 *    filesystem between deploys, so this is for local work only.
 *
 *  · **s3** — any S3-compatible bucket (Cloudflare R2, AWS S3, Supabase
 *    Storage), chosen automatically as soon as the S3_* variables are set.
 *
 * Credentials are read from the environment and never leave the server; no key
 * is ever sent to the browser, and nothing is hardcoded here.
 */

export type StorageDriver = "local" | "s3";

export interface StoredFile {
  key: string;
  url: string;
}

interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicUrl: string;
}

function s3Config(): S3Config | null {
  const endpoint = process.env.S3_ENDPOINT;
  const bucket = process.env.S3_BUCKET;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) return null;

  return {
    endpoint: endpoint.replace(/\/+$/, ""),
    region: process.env.S3_REGION || "auto",
    bucket,
    accessKeyId,
    secretAccessKey,
    // Falls back to the bucket URL when no CDN domain is configured.
    publicUrl: (process.env.S3_PUBLIC_URL || `${endpoint.replace(/\/+$/, "")}/${bucket}`).replace(
      /\/+$/,
      "",
    ),
  };
}

export function activeDriver(): StorageDriver {
  return s3Config() ? "s3" : "local";
}

/** Where uploads land locally. Inside `public`, so Next serves them directly. */
const LOCAL_ROOT = path.join(process.cwd(), "public");

/**
 * A storage key that cannot escape its folder or collide.
 *
 * The filename comes from the browser, so it is untrusted: everything outside
 * a small safe set is replaced, and the random suffix means uploading
 * "photo.jpg" twice never overwrites the first one.
 */
export function buildKey(filename: string): string {
  const parsed = path.parse(filename);
  const extension = parsed.ext.toLowerCase().replace(/[^a-z0-9.]/g, "").slice(0, 10) || "";
  const base =
    parsed.name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "file";

  const now = new Date();
  const suffix = Math.random().toString(36).slice(2, 8);
  return `uploads/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${base}-${suffix}${extension}`;
}

export async function putObject(
  key: string,
  body: Uint8Array,
  contentType: string,
): Promise<StoredFile> {
  const config = s3Config();
  if (config) return putToS3(config, key, body, contentType);

  const destination = path.join(LOCAL_ROOT, key);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, body);
  return { key, url: `/${key}` };
}

export async function deleteObject(key: string): Promise<void> {
  const config = s3Config();
  if (config) {
    await signedRequest(config, "DELETE", key, new Uint8Array(), "");
    return;
  }
  await unlink(path.join(LOCAL_ROOT, key)).catch(() => {
    // Already gone is the outcome we wanted.
  });
}

async function putToS3(
  config: S3Config,
  key: string,
  body: Uint8Array,
  contentType: string,
): Promise<StoredFile> {
  const response = await signedRequest(config, "PUT", key, body, contentType);
  if (!response.ok) {
    throw new Error(
      `Upload rejected by the storage bucket (${response.status}). Check the S3_* settings.`,
    );
  }
  return { key, url: `${config.publicUrl}/${key}` };
}

/* --- AWS Signature Version 4 ------------------------------------------------
   Written out rather than pulled from an SDK: it is one request type, the
   whole algorithm is below, and it keeps a large dependency out of the build.
   Every S3-compatible service accepts this. */

const hex = (value: Uint8Array | string) => createHash("sha256").update(value).digest("hex");
const hmac = (key: Uint8Array | string, value: string) =>
  new Uint8Array(createHmac("sha256", key).update(value).digest());

function encodeKey(key: string): string {
  // Each path segment is encoded, but the separators stay separators.
  return key.split("/").map(encodeURIComponent).join("/");
}

async function signedRequest(
  config: S3Config,
  method: "PUT" | "DELETE",
  key: string,
  body: Uint8Array,
  contentType: string,
): Promise<Response> {
  const url = new URL(`${config.endpoint}/${config.bucket}/${encodeKey(key)}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = amzDate.slice(0, 8);
  const payloadHash = hex(body);

  const headers: Record<string, string> = {
    host: url.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) headers["content-type"] = contentType;

  const signedHeaders = Object.keys(headers).sort();
  const canonicalHeaders = signedHeaders.map((name) => `${name}:${headers[name]}\n`).join("");
  const signedHeaderList = signedHeaders.join(";");

  const canonicalRequest = [
    method,
    url.pathname,
    "", // No query string on these requests.
    canonicalHeaders,
    signedHeaderList,
    payloadHash,
  ].join("\n");

  const scope = `${date}/${config.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    hex(canonicalRequest),
  ].join("\n");

  const signingKey = ["s3", "aws4_request"].reduce(
    (previous, part) => hmac(previous, part),
    hmac(hmac(`AWS4${config.secretAccessKey}`, date), config.region),
  );
  const signature = createHmac("sha256", signingKey).update(stringToSign).digest("hex");

  return fetch(url, {
    method,
    headers: {
      ...headers,
      Authorization:
        `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, ` +
        `SignedHeaders=${signedHeaderList}, Signature=${signature}`,
    },
    body: method === "PUT" ? (body as unknown as BodyInit) : undefined,
  });
}

/** Exposed for the signing self-test; not part of the storage interface. */
export const __signing = { hex, hmac, encodeKey, buildKey };
