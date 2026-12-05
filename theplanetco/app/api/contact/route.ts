import { NextResponse } from "next/server";
import { contactSchema } from "@/lib/validation";
import { deliver } from "@/lib/notify";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Honeypot
    if (body?.website) return NextResponse.json({ ok: true });

    const parsed = contactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    await deliver({
      kind: "contact",
      fields: Object.fromEntries(
        Object.entries(parsed.data).map(([k, v]) => [k, String(v)]),
      ),
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
