import { NextResponse } from "next/server";
import { chatRequestSchema } from "@/lib/validation";
import { answer } from "@/lib/chatbot";

/**
 * Chat endpoint.
 *
 * The widget posts the conversation here and never contacts a model provider
 * itself — that keeps any future API key server-side. Today `answer()` runs the
 * demo engine; wiring a real model is a change inside `lib/chatbot.ts` only.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = chatRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const result = await answer(parsed.data.messages);
    return NextResponse.json({ ok: true, ...result });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
