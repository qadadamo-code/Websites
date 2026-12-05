"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, X, Send, RotateCcw, AlertTriangle, WifiOff } from "lucide-react";
import { chatbot } from "@/content/chatbot";
import { site } from "@/content/site";
import { cn } from "@/lib/utils";

/**
 * Floating chat panel.
 *
 * Pure interface: it posts to `/api/chat` and never talks to a model provider,
 * so no key can leak into the bundle. Swapping the demo engine for a real model
 * happens in `lib/chatbot.ts` and changes nothing here.
 *
 * Covers the states a real assistant needs — empty, typing, loading, error,
 * offline — plus an inline lead form for when someone wants a human.
 */

interface Message {
  id: number;
  role: "user" | "assistant";
  content: string;
}

type Phase = "chat" | "lead" | "lead-sent";

let messageId = 0;
const nextId = () => ++messageId;

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([
    ...chatbot.openingSuggestions,
  ]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState(false);
  const [offline, setOffline] = useState(false);
  const [phase, setPhase] = useState<Phase>("chat");
  const [leadSending, setLeadSending] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);

  const panelRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  /* Network state — drives the offline banner and disables sending. */
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  /* Escape closes and returns focus to the launcher. */
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  /* Keep the newest message in view. */
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, thinking, phase]);

  useEffect(() => {
    if (open && phase === "chat") inputRef.current?.focus();
  }, [open, phase]);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || thinking) return;

    const outgoing: Message = { id: nextId(), role: "user", content: trimmed };
    const history = [...messages, outgoing];

    setMessages(history);
    setInput("");
    setSuggestions([]);
    setError(false);
    setThinking(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history.map(({ role, content }) => ({ role, content })),
        }),
      });
      if (!response.ok) throw new Error("Request failed");

      const data = await response.json();
      setMessages((prev) => [
        ...prev,
        { id: nextId(), role: "assistant", content: data.reply },
      ]);
      setSuggestions(data.suggestions ?? []);
      if (data.offerLead) setPhase("lead");
    } catch {
      setError(true);
    } finally {
      setThinking(false);
    }
  };

  const submitLead = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setLeadSending(true);
    setLeadError(null);

    try {
      const response = await fetch("/api/chat-lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          phone: form.get("phone") || undefined,
          company: form.get("company") || undefined,
          enquiry: form.get("enquiry"),
          transcript: messages.map((m) => `${m.role}: ${m.content}`).join("\n"),
        }),
      });
      if (!response.ok) throw new Error("Request failed");
      setPhase("lead-sent");
    } catch {
      setLeadError("Couldn't send that. Please try again, or email us directly.");
    } finally {
      setLeadSending(false);
    }
  };

  const reset = () => {
    setMessages([]);
    setSuggestions([...chatbot.openingSuggestions]);
    setPhase("chat");
    setError(false);
    setInput("");
  };

  return (
    <>
      {/* Launcher */}
      <button
        ref={toggleRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="chat-panel"
        aria-label={open ? "Close chat" : `Open chat — ${chatbot.title}`}
        className={cn(
          "fixed bottom-5 right-5 z-[60] grid h-14 w-14 place-items-center rounded-full border border-white/15 text-white shadow-[0_18px_40px_-12px_rgba(0,0,0,.8)] transition-all duration-300 ease-[var(--ease-gravity)] hover:scale-105 sm:bottom-6 sm:right-6",
          open ? "bg-space-2" : "bg-signal-ink",
        )}
      >
        {open ? (
          <X size={20} strokeWidth={1.75} />
        ) : (
          <MessageCircle size={22} strokeWidth={1.75} />
        )}
      </button>

      {/* Panel */}
      <div
        id="chat-panel"
        ref={panelRef}
        role="dialog"
        aria-label={chatbot.title}
        aria-modal="false"
        hidden={!open}
        className="fixed bottom-24 right-4 z-[60] flex h-[min(32rem,calc(100dvh-8rem))] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[var(--radius-glass)] border border-white/12 bg-void/95 shadow-[0_30px_80px_-24px_rgba(0,0,0,.9)] backdrop-blur-2xl sm:right-6 sm:w-[24rem]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex flex-col gap-0.5">
            <span className="flex items-center gap-2 text-body-sm font-semibold text-white">
              <span className="dot !h-1.5 !w-1.5" aria-hidden="true" />
              {chatbot.title}
            </span>
            <span className="text-[0.6875rem] leading-snug text-text-dim">
              {chatbot.disclaimer}
            </span>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={reset}
              aria-label="Start a new conversation"
              className="shrink-0 rounded-full border border-white/12 p-2 text-text-dim transition-colors duration-200 hover:border-signal/40 hover:text-white"
            >
              <RotateCcw size={13} strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* Offline banner */}
        {offline && (
          <p className="flex items-center gap-2 border-b border-white/10 bg-solar/10 px-5 py-2.5 text-[0.75rem] text-solar">
            <WifiOff size={13} strokeWidth={1.75} aria-hidden="true" />
            You&rsquo;re offline. Messages will send once you reconnect.
          </p>
        )}

        {/* Log */}
        <div
          ref={logRef}
          role="log"
          aria-live="polite"
          aria-atomic="false"
          className="flex-1 space-y-3 overflow-y-auto px-5 py-4"
        >
          {/* Empty state */}
          {messages.length === 0 && (
            <div className="rounded-[var(--radius-card)] border border-white/10 bg-white/[0.04] p-4">
              <p className="text-body-sm leading-relaxed text-text-on-dark">
                {chatbot.greeting}
              </p>
            </div>
          )}

          {messages.map((message) => (
            <div
              key={message.id}
              className={cn(
                "max-w-[85%] rounded-[var(--radius-card)] px-4 py-3 text-body-sm leading-relaxed",
                message.role === "user"
                  ? "ml-auto bg-signal-ink text-white"
                  : "border border-white/10 bg-white/[0.04] text-text-on-dark",
              )}
            >
              <span className="sr-only">
                {message.role === "user" ? "You said: " : "Assistant said: "}
              </span>
              {message.content}
            </div>
          ))}

          {/* Typing indicator */}
          {thinking && (
            <div className="flex w-fit items-center gap-1.5 rounded-[var(--radius-card)] border border-white/10 bg-white/[0.04] px-4 py-3.5">
              <span className="sr-only">Assistant is typing</span>
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className="h-1.5 w-1.5 animate-bounce rounded-full bg-ionosphere/70"
                  style={{ animationDelay: `${i * 140}ms` }}
                />
              ))}
            </div>
          )}

          {/* Error state */}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-card)] border border-[#e2657a]/40 bg-[#e2657a]/10 px-4 py-3 text-body-sm text-[#f0879a]"
            >
              <AlertTriangle size={14} strokeWidth={1.75} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>{chatbot.fallback}</span>
            </div>
          )}

          {/* Lead capture */}
          {phase === "lead" && (
            <form
              onSubmit={submitLead}
              className="rounded-[var(--radius-card)] border border-signal/30 bg-signal/[0.07] p-4"
            >
              <p className="t-mono mb-3 text-signal">Leave your details</p>

              <div className="flex flex-col gap-2.5">
                <label className="sr-only" htmlFor="chat-name">Your name</label>
                <input id="chat-name" name="name" required placeholder="Name *" className="field-input !py-2" />

                <label className="sr-only" htmlFor="chat-email">Email</label>
                <input id="chat-email" name="email" type="email" required placeholder="Email *" className="field-input !py-2" />

                <label className="sr-only" htmlFor="chat-phone">Phone</label>
                <input id="chat-phone" name="phone" type="tel" placeholder="Phone" className="field-input !py-2" />

                <label className="sr-only" htmlFor="chat-company">Company</label>
                <input id="chat-company" name="company" placeholder="Company" className="field-input !py-2" />

                <label className="sr-only" htmlFor="chat-enquiry">What do you need?</label>
                <textarea id="chat-enquiry" name="enquiry" required rows={2} placeholder="What do you need? *" className="field-input !py-2 resize-y" />
              </div>

              {leadError && (
                <p role="alert" className="field-error">{leadError}</p>
              )}

              <div className="mt-3 flex items-center gap-2">
                <button type="submit" disabled={leadSending} className="btn btn-primary !py-2 !text-[0.8125rem] disabled:opacity-70">
                  {leadSending ? "Sending…" : "Send to the team"}
                </button>
                <button
                  type="button"
                  onClick={() => setPhase("chat")}
                  className="text-[0.8125rem] text-text-dim underline underline-offset-4 transition-colors hover:text-white"
                >
                  Keep chatting
                </button>
              </div>
            </form>
          )}

          {phase === "lead-sent" && (
            <div className="rounded-[var(--radius-card)] border border-signal/30 bg-signal/[0.07] p-4">
              <p className="text-body-sm leading-relaxed text-text-on-dark">
                Thanks — that&rsquo;s with the team along with our conversation.
                You&rsquo;ll hear back within two working days.
              </p>
            </div>
          )}
        </div>

        {/* Suggestions */}
        {phase === "chat" && suggestions.length > 0 && !thinking && (
          <div className="flex flex-wrap gap-2 border-t border-white/10 px-5 py-3">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => void send(suggestion)}
                className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[0.75rem] text-text-dim transition-colors duration-200 hover:border-signal/40 hover:text-white"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send(input);
          }}
          className="flex items-center gap-2 border-t border-white/10 px-4 py-3"
        >
          <label htmlFor="chat-input" className="sr-only">
            Message {chatbot.name}
          </label>
          <input
            ref={inputRef}
            id="chat-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={chatbot.placeholder}
            disabled={offline}
            autoComplete="off"
            className="field-input flex-1 !py-2 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={thinking || offline || input.trim().length === 0}
            aria-label="Send message"
            className="btn btn-primary shrink-0 !px-3 !py-2 disabled:opacity-40"
          >
            <Send size={15} strokeWidth={2} aria-hidden="true" />
          </button>
        </form>

        <p className="border-t border-white/10 px-5 py-2.5 text-[0.6875rem] text-text-dim">
          Prefer a person?{" "}
          <a
            href={`mailto:${site.contact.email}`}
            className="text-signal underline underline-offset-4"
          >
            {site.contact.email}
          </a>
        </p>
      </div>
    </>
  );
}
