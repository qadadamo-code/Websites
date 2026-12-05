import { NextResponse } from "next/server";
import { chatLeadSchema } from "@/lib/validation";
import { deliver } from "@/lib/notify";

/** Lead captured inside the chat panel, with the transcript attached. */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = chatLeadSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    await deliver({
      kind: "chat-lead",
      fields: Object.fromEntries(
        Object.entries(parsed.data).map(([k, v]) => [k, String(v ?? "")]),
      ),
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
