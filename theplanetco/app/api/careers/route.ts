import { NextResponse } from "next/server";
import { applicationSchema } from "@/lib/validation";
import { deliver } from "@/lib/notify";

export async function POST(request: Request) {
  try {
    const form = await request.formData();

    const raw = {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      phone: String(form.get("phone") ?? ""),
      role: String(form.get("role") ?? ""),
      portfolio: String(form.get("portfolio") ?? ""),
      message: String(form.get("message") ?? ""),
      consent: String(form.get("consent")) === "true",
      website: String(form.get("website") ?? ""),
    };

    if (raw.website) return NextResponse.json({ ok: true });

    const parsed = applicationSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const cv = form.get("cv");
    const attachment =
      cv instanceof File && cv.size > 0 ? { filename: cv.name, size: cv.size } : null;

    await deliver({
      kind: "careers",
      fields: Object.fromEntries(
        Object.entries(parsed.data).map(([k, v]) => [k, String(v)]),
      ),
      attachment,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
