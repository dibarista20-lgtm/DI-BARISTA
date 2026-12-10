"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const VISITOR_KEY = "dib_vid";
const SESSION_KEY = "dib_visit";
/** A tab left alone this long starts a new visit. */
const IDLE_MS = 30 * 60_000;
const ID = /^[A-Za-z0-9_-]{8,64}$/;

interface Visit {
  id: string;
  at: number;
  referrer?: string;
  utm?: string;
}

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "")
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

function visitorId(): string {
  try {
    const saved = localStorage.getItem(VISITOR_KEY);
    if (saved && ID.test(saved)) return saved;
    const id = newId();
    localStorage.setItem(VISITOR_KEY, id);
    return id;
  } catch {
    return newId();
  }
}

/** This tab's visit: kept while the shopper keeps browsing, with where it came from. */
function currentVisit(): Visit {
  const now = Date.now();
  let visit: Visit | null = null;
  try {
    visit = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null") as Visit | null;
  } catch {
    visit = null;
  }
  if (!visit || !ID.test(visit.id) || now - visit.at > IDLE_MS) {
    const q = new URLSearchParams(window.location.search);
    const utm =
      q.get("utm_source") ?? (q.has("fbclid") ? "facebook" : q.has("gclid") ? "google" : q.has("ttclid") ? "tiktok" : null);
    visit = { id: newId(), at: now, referrer: document.referrer || undefined, utm: utm?.slice(0, 60) || undefined };
  }
  visit.at = now;
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(visit));
  } catch {
    // Private mode: the visit just isn't remembered between pages.
  }
  return visit;
}

/**
 * Tells the API which storefront page was opened, for the dashboard's
 * Visitors page. A random id stands for the browser; nothing personal is sent.
 */
export function VisitTracker() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || last.current === pathname) return;
    last.current = pathname;
    const path = pathname.replace(/^\/(en|ar)(?=\/|$)/, "") || "/";
    const visit = currentVisit();
    fetch("/api/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        visitorId: visitorId(),
        sessionId: visit.id,
        path: path.slice(0, 300),
        referrer: visit.referrer?.slice(0, 500),
        utm: visit.utm,
      }),
    }).catch(() => {});
  }, [pathname]);

  return null;
}
