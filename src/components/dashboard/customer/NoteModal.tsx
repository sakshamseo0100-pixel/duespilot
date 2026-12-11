"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/api-client";

const CALL_OUTCOMES = ["Connected", "No answer", "Left voicemail", "Busy", "Wrong number"];

export function NoteModal({
  open,
  mode,
  customerId,
  onClose,
  onDone,
}: {
  open: boolean;
  mode: "NOTE" | "CALL";
  customerId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [content, setContent] = useState("");
  const [callOutcome, setCallOutcome] = useState(CALL_OUTCOMES[0]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!content.trim()) {
      setError(mode === "CALL" ? "Add a summary of the call." : "Note cannot be empty.");
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/api/customers/${customerId}/notes`, {
        type: mode,
        content: content.trim(),
        callOutcome: mode === "CALL" ? callOutcome : undefined,
      });
      setContent("");
      onClose();
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={mode === "CALL" ? "Log a Call" : "Add a Note"}>
      <form className="space-y-4" onSubmit={submit}>
        {mode === "CALL" && (
          <label className="block text-sm">
            <span className="font-medium text-ink">Outcome</span>
            <select
              value={callOutcome}
              onChange={(e) => setCallOutcome(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            >
              {CALL_OUTCOMES.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </label>
        )}
        <label className="block text-sm">
          <span className="font-medium text-ink">{mode === "CALL" ? "What was discussed" : "Note"}</span>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={4}
            autoFocus
            placeholder={mode === "CALL" ? "e.g. Confirmed payment will go out Friday." : "e.g. Prefers WhatsApp over email."}
            className="mt-1.5 w-full resize-none rounded-lg border border-border bg-surface text-ink px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === "CALL" ? "Save Call Log" : "Save Note"}
        </Button>
      </form>
    </Modal>
  );
}
