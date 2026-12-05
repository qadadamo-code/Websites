import { NextResponse } from "next/server";
import { crmDemoSchema } from "@/lib/validation";
import { deliver } from "@/lib/notify";

/** CRM demo request. No pricing is quoted here — the team replies with terms. */
export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (body?.website) return NextResponse.json({ ok: true });

    const parsed = crmDemoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    await deliver({
      kind: "crm-demo",
      fields: Object.fromEntries(
        Object.entries(parsed.data).map(([k, v]) => [k, String(v ?? "")]),
      ),
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
