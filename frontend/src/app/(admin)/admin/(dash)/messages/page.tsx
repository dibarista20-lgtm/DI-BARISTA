"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Suspense, useState } from "react";
import { ChevronDown, Mail, MailOpen, MessageCircle, Reply, Trash2 } from "lucide-react";
import { useIsAdmin } from "@/components/admin/session";
import { Avatar, Button, EmptyRow, ErrorLine, PageTitle, Pagination, Pill, Segmented, SkeletonRows, TableCard } from "@/components/admin/kit";
import { useAdmin } from "@/lib/admin-i18n";
import { api, getPage } from "@/lib/admin/api";
import type { Message } from "@/lib/admin/types";
import { useUrlState } from "@/lib/admin/url-state";

type Tab = "all" | "unread" | "read";

function wa(phone: string) {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("01") && d.length === 11) d = `2${d}`;
  return `https://wa.me/${d}`;
}

function MessagesInner() {
  const { t, date, ago } = useAdmin();
  const isAdmin = useIsAdmin();
  const qc = useQueryClient();
  const url = useUrlState();
  const tab = (["unread", "read"].includes(url.get("tab")) ? url.get("tab") : "all") as Tab;
  const page = Number(url.get("page", "1")) || 1;
  const [open, setOpen] = useState<string | null>(null);
  const query = { unread: tab === "unread" ? "1" : undefined, read: tab === "read" ? "1" : undefined, page, limit: 20 };
  const list = useQuery({
    queryKey: ["admin", "messages", query],
    queryFn: () => getPage<Message>("contact/messages", query),
    placeholderData: keepPreviousData,
  });
  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Message["status"] }) => api(`contact/messages/${id}`, { method: "PATCH", body: { status } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "messages"] }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`contact/messages/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "messages"] }),
  });
  const meta = list.data?.meta;
  const docs = list.data?.data ?? [];
  const all = meta?.allCount ?? 0;
  const unread = meta?.newCount ?? 0;

  const toggle = (m: Message) => {
    const next = open === m.id ? null : m.id;
    setOpen(next);
    // Opening a new message marks it as read.
    if (next && m.status === "NEW") update.mutate({ id: m.id, status: "READ" });
  };

  return (
    <>
      <PageTitle title={t("Messages")} aside={meta ? <p className="text-sm text-muted">{t("{n} unread", { n: unread })}</p> : null} />
      <ErrorLine error={list.error || update.error || remove.error} />
      <TableCard
        title={t("Inbox")}
        count={meta?.totalDocs}
        toolbar={
          <Segmented
            label={t("Messages")}
            value={tab}
            onChange={(v) => url.set({ tab: v === "all" ? null : v })}
            options={[
              { value: "all", label: t("All"), count: all },
              { value: "unread", label: t("Unread"), count: unread },
              { value: "read", label: t("Read"), count: Math.max(0, all - unread) },
            ]}
          />
        }
        footer={(meta?.totalPages ?? 1) > 1 ? <Pagination page={page} totalPages={meta?.totalPages ?? 1} onPage={(p) => url.set({ page: p })} /> : undefined}
      >
        {list.isPending ? (
          <div className="p-5">
            <SkeletonRows rows={6} />
          </div>
        ) : docs.length === 0 ? (
          <EmptyRow>{tab === "unread" ? t("No unread messages.") : t("No messages yet. Messages from the contact form land here.")}</EmptyRow>
        ) : (
          <ul className={`divide-y divide-ink/8 transition-opacity dark:divide-white/6 ${list.isFetching ? "opacity-60" : ""}`}>
            {docs.map((m) => {
              const isOpen = open === m.id;
              const isNew = m.status === "NEW";
              return (
                <li key={m.id} className={isNew ? "bg-brand/[0.04]" : ""}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`msg-${m.id}`}
                    onClick={() => toggle(m)}
                    className="flex w-full items-start gap-3 px-5 py-3.5 text-start transition-colors hover:bg-ink/[0.035]"
                  >
                    <Avatar name={m.name || m.email} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        {isNew ? <span aria-label={t("Unread")} className="size-2 shrink-0 rounded-full bg-brand" /> : null}
                        <span className={`truncate text-sm ${isNew ? "font-semibold" : "font-medium"}`}>{m.name || m.email}</span>
                        <span dir="ltr" className="hidden truncate text-xs text-muted sm:inline">
                          {m.email}
                        </span>
                        {m.status === "REPLIED" ? (
                          <Pill tone="success" dot={false}>
                            {t("Replied")}
                          </Pill>
                        ) : null}
                      </span>
                      <span className={`mt-0.5 block truncate text-sm ${isNew ? "" : "text-muted"}`}>
                        {m.subject ? <span className="font-medium text-ink">{m.subject} · </span> : null}
                        {isOpen ? "" : m.message}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-xs whitespace-nowrap text-muted" title={date(m.createdAt)}>
                      {ago(m.createdAt)}
                      <ChevronDown className={`size-4 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
                    </span>
                  </button>
                  {isOpen ? (
                    <div id={`msg-${m.id}`} className="px-5 pb-5 ps-16">
                      <p className="text-xs text-muted">
                        <span dir="ltr">{[m.email, m.phone].filter(Boolean).join(" · ")}</span> · {date(m.createdAt)}
                      </p>
                      <p className="mt-3 max-w-3xl text-sm leading-relaxed break-words whitespace-pre-wrap" dir="auto">
                        {m.message}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <a
                          className="ad-btn-primary ad-btn-sm"
                          href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject || "DI BARISTA"}`)}`}
                          onClick={() => m.status !== "REPLIED" && update.mutate({ id: m.id, status: "REPLIED" })}
                        >
                          <Reply className="size-3.5" aria-hidden /> {t("Reply by email")}
                        </a>
                        {m.phone ? (
                          <a className="ad-btn ad-btn-sm" href={wa(m.phone)} target="_blank" rel="noopener">
                            <MessageCircle className="size-3.5" aria-hidden /> WhatsApp
                          </a>
                        ) : null}
                        {m.status === "NEW" ? (
                          <Button size="sm" onClick={() => update.mutate({ id: m.id, status: "READ" })}>
                            <MailOpen className="size-3.5" aria-hidden /> {t("Mark as read")}
                          </Button>
                        ) : (
                          <Button size="sm" onClick={() => update.mutate({ id: m.id, status: "NEW" })}>
                            <Mail className="size-3.5" aria-hidden /> {t("Mark as unread")}
                          </Button>
                        )}
                        {isAdmin ? (
                          <Button size="sm" variant="danger" onClick={() => window.confirm(t("Delete this message?")) && remove.mutate(m.id)}>
                            <Trash2 className="size-3.5" aria-hidden /> {t("Delete")}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </TableCard>
    </>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<SkeletonRows rows={6} />}>
      <MessagesInner />
    </Suspense>
  );
}
