import { site } from "@/content/site";

/**
 * Outbound notification adapter.
 *
 * No provider is wired up yet and no credentials are invented. Every route
 * calls `deliver()`; when the relevant environment variables are absent the
 * submission is logged server-side and the route still returns success, so the
 * site works out of the box. Fill in the marked block to connect a real
 * provider (Resend, SendGrid, a CRM webhook, or anything else).
 *
 * See .env.example for the variables each integration expects.
 */

export interface Submission {
  kind:
    | "project"
    | "contact"
    | "careers"
    | "newsletter"
    | "course-interest"
    | "crm-demo"
    | "chat-lead";
  fields: Record<string, string>;
  attachment?: { filename: string; size: number } | null;
}

export async function deliver(submission: Submission): Promise<void> {
  const webhook = process.env.FORM_WEBHOOK_URL;
  const apiKey = process.env.EMAIL_API_KEY;
  const to = process.env.CONTACT_EMAIL_TO ?? site.contact.email;

  // --- Option A: forward to a webhook (CRM, Zapier, Make, n8n) -------------
  if (webhook) {
    await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...submission, receivedAt: new Date().toISOString() }),
    });
    return;
  }

  // --- Option B: transactional email --------------------------------------
  if (apiKey) {
    // Wire your provider here, e.g. Resend:
    //
    //   const { Resend } = await import("resend");
    //   await new Resend(apiKey).emails.send({
    //     from: process.env.EMAIL_FROM!,
    //     to,
    //     subject: `New ${submission.kind} enquiry — Planet`,
    //     text: Object.entries(submission.fields)
    //       .map(([k, v]) => `${k}: ${v}`)
    //       .join("\n"),
    //   });
    //
    // Left unimplemented on purpose: no provider is assumed and no fake
    // credentials are committed.
    console.info(`[planet] ${submission.kind} enquiry ready to email to ${to}`);
    return;
  }

  // --- Fallback: log so nothing is silently lost in development ------------
  console.info(
    `[planet] ${submission.kind} submission received (no delivery configured):`,
    submission.fields,
    submission.attachment ?? "",
  );
}
