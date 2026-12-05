import { NextResponse } from "next/server";
import { newsletterSchema } from "@/lib/validation";
import { deliver } from "@/lib/notify";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = newsletterSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    await deliver({ kind: "newsletter", fields: { email: parsed.data.email } });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
