import { NextResponse } from "next/server";
import { projectEnquirySchema } from "@/lib/validation";
import { deliver } from "@/lib/notify";

export async function POST(request: Request) {
  try {
    const form = await request.formData();

    const raw = {
      name: String(form.get("name") ?? ""),
      company: String(form.get("company") ?? ""),
      email: String(form.get("email") ?? ""),
      phone: String(form.get("phone") ?? ""),
      location: String(form.get("location") ?? ""),
      services: String(form.get("services") ?? "").split(",").filter(Boolean),
      description: String(form.get("description") ?? ""),
      goals: String(form.get("goals") ?? ""),
      budget: String(form.get("budget") ?? ""),
      timeline: String(form.get("timeline") ?? ""),
      referral: String(form.get("referral") ?? ""),
      consent: String(form.get("consent")) === "true",
      website: String(form.get("website") ?? ""),
    };

    // Honeypot — respond 200 so bots learn nothing, but drop the submission.
    if (raw.website) return NextResponse.json({ ok: true });

    const parsed = projectEnquirySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const brief = form.get("brief");
    const attachment =
      brief instanceof File && brief.size > 0
        ? { filename: brief.name, size: brief.size }
        : null;

    await deliver({
      kind: "project",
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
