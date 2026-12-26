import { chatbot, intents } from "@/content/chatbot";

/**
 * Chatbot brain, server-side only.
 *
 * The seam between the interface and any future model lives here. The widget
 * never talks to a provider directly — it posts to `/api/chat`, which calls
 * `answer()`. Swapping the demo engine for a real model means changing this
 * file and nothing in the UI.
 *
 * Credentials stay on the server. Nothing in this module is imported by a
 * client component, and no key is ever sent to the browser.
 */

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatAnswer {
  reply: string;
  suggestions?: string[];
  /** Tells the widget to offer the lead-capture form after this reply. */
  offerLead?: boolean;
  /** `demo` until a model is wired up — surfaced so the UI can be honest. */
  source: "demo" | "model";
}

/** Words too common to carry meaning in a two-line question. */
const STOP_WORDS = new Set([
  "the", "a", "an", "is", "are", "do", "does", "you", "your", "i", "me", "my",
  "we", "it", "to", "of", "and", "or", "for", "in", "on", "with", "can", "how",
  "what", "about", "please", "hi", "hello", "hey", "thanks", "thank",
]);

function tokenise(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

/**
 * Scores each intent by keyword overlap and returns the best match.
 *
 * Multi-word keywords are checked against the raw string so phrases like
 * "case study" or "how much" still match; single words are matched against
 * tokens so "courses" hits "course".
 */
function matchIntent(message: string) {
  const text = message.toLowerCase();
  const tokens = tokenise(message);
  if (tokens.length === 0) return null;

  let best: { intent: (typeof intents)[number]; score: number } | null = null;

  for (const intent of intents) {
    let score = 0;

    for (const keyword of intent.keywords) {
      if (keyword.includes(" ")) {
        // Phrases are worth more — they are far less likely to collide.
        if (text.includes(keyword)) score += 3;
        continue;
      }
      for (const token of tokens) {
        if (token === keyword) score += 2;
        else if (token.startsWith(keyword) || keyword.startsWith(token)) score += 1;
      }
    }

    if (score > 0 && (!best || score > best.score)) best = { intent, score };
  }

  // Require more than a single fuzzy stem hit before claiming a match,
  // otherwise unrelated questions get confidently wrong answers.
  return best && best.score >= 2 ? best.intent : null;
}

/**
 * Produce a reply for the latest user message.
 *
 * To connect a real model, branch here on the provider key and fall back to the
 * demo engine when it is absent, e.g.
 *
 *   const key = process.env.CHATBOT_API_KEY;
 *   if (key) return callProvider(key, messages, buildContext(intents));
 *
 * Keep `intents` as the retrieval corpus so the assistant stays grounded in
 * facts the site actually states.
 */
export async function answer(messages: ChatMessage[]): Promise<ChatAnswer> {
  const latest = [...messages].reverse().find((m) => m.role === "user");

  if (!latest || latest.content.trim().length === 0) {
    return {
      reply: chatbot.greeting,
      suggestions: [...chatbot.openingSuggestions],
      source: "demo",
    };
  }

  const intent = matchIntent(latest.content);

  if (!intent) {
    return {
      reply: chatbot.unknown,
      suggestions: ["Talk to a person", "What services do you offer?"],
      offerLead: true,
      source: "demo",
    };
  }

  return {
    reply: intent.reply,
    suggestions: intent.suggestions,
    offerLead: intent.offerLead,
    source: "demo",
  };
}
