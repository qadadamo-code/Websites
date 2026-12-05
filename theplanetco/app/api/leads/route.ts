import { NextResponse } from "next/server";
import { z } from "zod";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { db } from "@/lib/db";

const schema = z.object({
  kind: z.enum(["quote", "brief", "contact"]),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().max(40).optional().default(""),
  company: z.string().trim().max(160).optional().default(""),
  lang: z.enum(["en", "ar"]).optional().default("en"),
  data: z.record(z.string(), z.unknown()).optional().default({}),
  website: z.string().optional(), // honeypot
});

const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 8;
}

/** Best-effort email through the host's sendmail (cPanel). Never blocks the response for long. */
function notify(subject: string, body: string) {
  const bin = ["/usr/sbin/sendmail", "/usr/lib/sendmail"].find((p) => existsSync(p));
  const to = process.env.CONTACT_EMAIL_TO || "info@theplanetco.com";
  if (!bin) return;
  try {
    const p = spawn(bin, ["-t", "-i"], { stdio: ["pipe", "ignore", "ignore"] });
    const msg = [`To: ${to}`, `From: Planet website <no-reply@theplanetco.com>`, `Subject: =?UTF-8?B?${Buffer.from(subject).toString("base64")}?=`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "", body].join("\n");
    p.stdin.end(msg);
    setTimeout(() => p.kill(), 8000).unref();
  } catch {}
}

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (limited(ip)) return NextResponse.json({ ok: false, error: "rate" }, { status: 429 });
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ ok: false, errors: parsed.error.flatten().fieldErrors }, { status: 400 });
    const { website, lang, ...v } = parsed.data;
    if (website) return NextResponse.json({ ok: true });

    const lead = await db.lead.create({ data: { kind: v.kind, name: v.name, email: v.email, phone: v.phone, company: v.company, data: { ...v.data, lang } as object } });

    const lines = Object.entries(v.data).map(([k, val]) => `${k}: ${Array.isArray(val) ? val.join(", ") : String(val)}`);
    notify(
      `New ${v.kind} — ${v.name}${v.company ? ` (${v.company})` : ""}`,
      [`Name: ${v.name}`, `Email: ${v.email}`, `Phone: ${v.phone}`, `Company: ${v.company}`, "", ...lines, "", `Open in admin: https://theplanetco.com/admin/leads/${lead.id}`].join("\n"),
    );
    return NextResponse.json({ ok: true, id: lead.id });
  } catch (e) {
    console.error("[leads]", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
