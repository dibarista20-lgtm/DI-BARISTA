"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { ArrowUp, RotateCcw, Sparkles } from "lucide-react";
import { useAdmin } from "@/lib/admin-i18n";
import { api } from "@/lib/admin/api";
import { ErrorLine } from "@/components/admin/kit";

type Turn = { role: "user" | "assistant"; content: string };
type Reply = { reply: string; generatedAt: string; model: string };

const SUGGESTIONS = [
  "Which products sell best, and which barely move?",
  "What is running low on stock?",
  "Who are my best customers?",
  "Give me three ideas to raise the average order.",
];

/* ---------- a small, safe Markdown renderer (no HTML injection) ---------- */

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const k = `${key}-${i++}`;
    if (tok.startsWith("**")) out.push(<strong key={k} className="font-semibold text-ink">{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("`")) out.push(<code key={k} className="rounded bg-ink/8 px-1 py-px font-mono text-[0.85em]">{tok.slice(1, -1)}</code>);
    else out.push(<em key={k}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const k = `b${i}`;
    if (!line.trim()) { i++; continue; }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      blocks.push(<p key={k} className={`${h[1].length <= 2 ? "text-base" : "text-sm"} mt-1 font-semibold tracking-tight text-ink`}>{inline(h[2], k)}</p>);
      i++;
      continue;
    }
    if (line.trim().startsWith("|") && lines[i + 1]?.match(/^\s*\|?\s*:?-{2,}/)) {
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]));
      blocks.push(
        <div key={k} className="-mx-1 overflow-x-auto">
          <table className="ad-table min-w-full text-sm">
            <thead><tr>{head.map((c, j) => <th key={j} className="text-start">{inline(c, `${k}h${j}`)}</th>)}</tr></thead>
            <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((c, j) => <td key={j} className="tabular-nums">{inline(c, `${k}r${ri}c${j}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d/.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*•]|\d+[.)])\s+/, ""));
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List key={k} className={`${ordered ? "list-decimal" : "list-disc"} space-y-1 ps-5 marker:text-muted`}>
          {items.map((it, j) => <li key={j}>{inline(it, `${k}l${j}`)}</li>)}
        </List>,
      );
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*\||\s*([-*•]|\d+[.)])\s)/.test(lines[i])) para.push(lines[i++]);
    if (!para.length) para.push(lines[i++]);
    blocks.push(<p key={k}>{inline(para.join(" "), k)}</p>);
  }
  return <div className="space-y-3 text-sm leading-relaxed text-ink/90">{blocks}</div>;
}

/* ---------------------------------- page ---------------------------------- */

export function AiAnalyst() {
  const { t } = useAdmin();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const ask = useMutation({
    mutationFn: (vars: { message: string; history: Turn[] }) =>
      api<Reply>("admin/ai/chat", { method: "POST", body: vars }).then((r) => r.data),
    onSuccess: (data) => setTurns((prev) => [...prev, { role: "assistant", content: data.reply }]),
  });

  // keep the newest message in view, above the pinned composer
  useEffect(() => {
    if (turns.length) window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
  }, [turns.length, ask.isPending]);

  // the box grows with the text, up to about eight lines
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 208)}px`;
  }, [draft]);

  function send(text: string) {
    const message = text.trim().slice(0, 2000);
    if (!message || ask.isPending) return;
    const history = turns.slice(-6);
    setTurns((prev) => [...prev, { role: "user", content: message }]);
    setDraft("");
    ask.mutate({ message, history });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(draft);
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(draft);
    }
  }

  function reset() {
    setTurns([]);
    ask.reset();
    inputRef.current?.focus();
  }

  return (
    // fills the screen under the top bar; the composer stays pinned to the bottom while the chat scrolls
    <div className="-mb-20 flex min-h-[calc(100dvh-5.5rem)] flex-col">
      <div className="flex items-center justify-between gap-3 pb-2">
        <h1 className="text-lg font-semibold tracking-tight">{t("AI Analyst")}</h1>
        {turns.length > 0 && (
          <button type="button" className="ad-btn ad-btn-sm" onClick={reset}>
            <RotateCcw className="size-3.5" aria-hidden />
            {t("New chat")}
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col" aria-live="polite">
        {turns.length === 0 ? (
          <div className="m-auto flex w-full max-w-2xl flex-col items-center py-10 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-brand/15 text-accent">
              <Sparkles className="size-5" aria-hidden />
            </span>
            <h2 className="mt-4 text-[clamp(1.3rem,2.4vw,1.7rem)] font-semibold tracking-tight">{t("Ask about your store")}</h2>
            <p className="mt-1.5 text-sm text-muted">{t("Answers use your live sales, stock, customers and coupons.")}</p>
            <div className="mt-7 grid w-full gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(t(s))}
                  className="rounded-2xl border border-ink/12 bg-panel px-4 py-3 text-start text-sm text-ink/85 transition-colors hover:border-ink/30 hover:bg-ink/[0.035] dark:border-white/10"
                >
                  {t(s)}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-3xl space-y-7 py-6">
            {turns.map((turn, i) =>
              turn.role === "user" ? (
                <div key={i} className="flex justify-end">
                  <p dir="auto" className="max-w-[85%] whitespace-pre-wrap rounded-3xl bg-ink/[0.07] px-4 py-2.5 text-sm leading-relaxed dark:bg-white/10">
                    {turn.content}
                  </p>
                </div>
              ) : (
                <div key={i} dir="auto" className="min-w-0">
                  <Markdown text={turn.content} />
                </div>
              ),
            )}
            {ask.isPending && (
              <div className="space-y-2.5" aria-label={t("Thinking…")}>
                <div className="flex items-center gap-2 text-sm text-muted">
                  <span className="size-2 rounded-full bg-brand motion-safe:animate-pulse" aria-hidden />
                  {t("Thinking…")}
                </div>
                <div className="h-3 w-3/4 animate-pulse rounded bg-ink/8" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-ink/8" />
              </div>
            )}
            {ask.isError && <ErrorLine error={ask.error} />}
          </div>
        )}
      </div>

      <form onSubmit={onSubmit} className="sticky bottom-0 z-10 -mx-4 bg-gradient-to-t from-canvas from-70% to-transparent px-4 pt-6 pb-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-[1.75rem] border border-ink/12 bg-panel p-2 ps-4 shadow-lg shadow-ink/[0.06] focus-within:border-ink/35 focus-within:ring-2 focus-within:ring-brand/20 dark:border-white/12 dark:shadow-black/30">
          <label htmlFor="ai-q" className="sr-only">{t("Your question")}</label>
          <textarea
            id="ai-q"
            ref={inputRef}
            dir="auto"
            rows={1}
            maxLength={2000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
            placeholder={t("Ask about sales, stock, customers or coupons…")}
            className="max-h-52 min-h-10 flex-1 resize-none rounded-none border-0 bg-transparent px-0 py-2 text-sm leading-6 text-ink outline-none placeholder:text-muted focus:ring-0 focus-visible:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim() || ask.isPending}
            aria-label={t("Send")}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-on-brand transition-opacity hover:bg-brand-deep disabled:opacity-35"
          >
            <ArrowUp className="size-4.5" aria-hidden />
          </button>
        </div>
        <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-muted">
          {t("Enter to send · Shift+Enter for a new line. Check important numbers before acting on them.")}
        </p>
      </form>
    </div>
  );
}
