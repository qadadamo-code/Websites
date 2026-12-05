import { NextResponse } from "next/server";
import { courseInterestSchema } from "@/lib/validation";
import { deliver } from "@/lib/notify";

/**
 * Course interest register.
 *
 * Stores nothing itself — it hands off through `deliver()`, so the same webhook
 * or email provider used by the other forms picks it up. Point
 * FORM_WEBHOOK_URL at a CRM or mailing list to collect these properly.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Honeypot — respond 200 so bots learn nothing, but drop the submission.
    if (body?.website) return NextResponse.json({ ok: true });

    const parsed = courseInterestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    await deliver({
      kind: "course-interest",
      fields: {
        ...Object.fromEntries(
          Object.entries(parsed.data).map(([k, v]) => [k, String(v)]),
        ),
        subjects: parsed.data.subjects.join(", "),
      },
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
