"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Bot, Send, Sparkles, X } from "lucide-react";
import { api, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";

// Mixed English + Hinglish on purpose — most of our users type the way they
// talk, and the model answers in whichever language the question came in.
const SUGGESTED_QUERIES = [
  "Which customers have dues pending?",
  "Kaunse customers ka payment sabse zyada overdue hai?",
  "Which follow-ups are pending?",
  "Kis customer ko aaj call karna chahiye?",
  "Who are my highest-risk customers right now?",
  "Is hafte kitna paisa aana expected hai?",
];

type Message = { role: "user" | "assistant" | "error"; text: string; upgrade?: boolean };

// A right-hand "Ask AI" panel: real questions, answered by actually reading
// this org's own invoices and follow-ups and handing that (and only that)
// to the model — never a canned or made-up reply. See
// src/app/api/ai/assistant/route.ts for how the answer is grounded.
export function AiAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  // Pulses the launcher until it's opened once, so a first-time visitor
  // actually notices it — then settles down for good.
  const [drawAttention, setDrawAttention] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  async function ask(question: string) {
    if (!question.trim() || loading) return;
    setMessages((m) => [...m, { role: "user", text: question }]);
    setInput("");
    setLoading(true);
    try {
      const res = await api.post<{ answer: string }>("/api/ai/assistant", { question });
      setMessages((m) => [...m, { role: "assistant", text: res.answer }]);
    } catch (err) {
      const text =
        err instanceof ApiError ? err.message : "Something went wrong answering that — try again.";
      const code = err instanceof ApiError ? (err.body?.code as string | undefined) : undefined;
      const upgrade = code === "AI_NOT_ON_PLAN" || code === "AI_ALLOWANCE_EXCEEDED";
      setMessages((m) => [...m, { role: "error", text, upgrade }]);
    } finally {
      setLoading(false);
      requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }));
    }
  }

  return (
    <>
      {/* Floating launcher, bottom-right — low enough to stay clear of any
          dropdown (e.g. the date-range picker) opened near the top of a page */}
      {!open && (
        <div className="fixed bottom-6 right-5 z-40 flex flex-col items-end">
          {/* Decorative mascot — purely for attention, clicking it opens the
              same assistant as the pill button below it. */}
          <button
            onClick={() => { setOpen(true); setDrawAttention(false); }}
            aria-label="Open Ask AI"
            className="animate-robot-float mb-1 h-16 w-16 cursor-pointer drop-shadow-lg transition-transform hover:scale-110"
          >
            <Image src="/ai-robot.png" alt="" width={122} height={242} className="h-full w-full object-contain" priority />
          </button>

          <button
            onClick={() => { setOpen(true); setDrawAttention(false); }}
            className="relative flex items-center gap-2 rounded-full bg-gradient-to-br from-blue to-indigo-600 px-4 py-3 text-white shadow-lg shadow-blue/30 transition-transform hover:scale-105"
          >
            {drawAttention && (
              <span className="absolute -inset-1 -z-10 animate-ping rounded-full bg-blue/50" />
            )}
            <Sparkles className="h-5 w-5" />
            <span className="text-sm font-semibold">Ask AI</span>
          </button>
        </div>
      )}

      {/* Slide-over panel */}
      <div
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-border bg-surface shadow-2xl transition-transform duration-200",
          open ? "translate-x-0" : "translate-x-full"
        )}
      >
        <div className="flex items-center justify-between border-b border-border bg-gradient-to-br from-blue to-indigo-600 px-5 py-4 text-white">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5" />
            <h3 className="font-semibold">Ask AI</h3>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
          <p className="text-xs text-ink-soft">
            Ask about dues or follow-ups — answers are read live from your own data, not guessed.
          </p>

          {messages.length === 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {SUGGESTED_QUERIES.map((q) => (
                <button
                  key={q}
                  onClick={() => ask(q)}
                  className="rounded-full border border-border bg-bg px-3 py-1.5 text-left text-xs font-medium text-ink hover:border-blue/40 hover:bg-blue/5"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {messages.map((m, i) => (
            <div
              key={i}
              className={cn(
                "max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed",
                m.role === "user" && "ml-auto bg-blue text-white",
                m.role === "assistant" && "bg-bg text-ink",
                m.role === "error" && "bg-red-50 text-error"
              )}
            >
              {m.text}
              {m.upgrade && (
                <Link href="/dashboard/billing" className="mt-2 block text-xs font-semibold text-blue hover:underline">
                  Upgrade Plan →
                </Link>
              )}
            </div>
          ))}

          {loading && (
            <div className="max-w-[85%] rounded-xl bg-bg px-3.5 py-2.5 text-sm text-ink-soft">
              Reading your data and thinking…
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="flex items-center gap-2 border-t border-border p-3"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about a customer or follow-up…"
            className="flex-1 rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-blue"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue text-white disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>

      {open && <div className="fixed inset-0 z-40 bg-navy/10" onClick={() => setOpen(false)} />}
    </>
  );
}
