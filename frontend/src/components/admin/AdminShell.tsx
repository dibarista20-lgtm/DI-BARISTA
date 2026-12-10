"use client";

import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  ChevronDown,
  ExternalLink,
  Eye,
  Layers,
  LayoutGrid,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Moon,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Sun,
  Users2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { useAdmin } from "@/lib/admin-i18n";
import { getPage } from "@/lib/admin/api";
import type { SessionUser } from "@/lib/admin/types";
import { onForegroundPush } from "@/lib/admin/push";
import { SessionContext } from "./session";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

const MAIN: NavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutGrid, exact: true },
  { href: "/admin/orders", label: "Orders", icon: ShoppingBag },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/visitors", label: "Visitors", icon: Eye },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/customers", label: "Customers", icon: Users2 },
  { href: "/admin/messages", label: "Messages", icon: Mail },
  { href: "/admin/marketing", label: "Marketing", icon: Megaphone },
  { href: "/admin/catalog", label: "Catalog", icon: Layers },
  { href: "/admin/ai", label: "AI Analyst", icon: Sparkles },
];
const SETTINGS: NavItem = { href: "/admin/store", label: "Store", icon: Store };

const ROLE_LABEL: Record<string, string> = { SUPER_ADMIN: "Owner", ADMIN: "Admin", STAFF: "Staff" };

const isActive = (pathname: string, l: NavItem) =>
  l.exact ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`);

const initials = (u: SessionUser) =>
  u.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || u.email[0].toUpperCase();

const noop = () => () => {};

type SessionResult = { state: "ok"; user: SessionUser } | { state: "guest" } | { state: "forbidden" };

async function loadSession(): Promise<SessionResult> {
  const res = await fetch("/api/admin/session", { cache: "no-store" });
  if (res.status === 401) return { state: "guest" };
  if (res.status === 403) return { state: "forbidden" };
  const json = (await res.json()) as { data?: { user?: SessionUser } };
  if (!json.data?.user) return { state: "guest" };
  if (!["STAFF", "ADMIN", "SUPER_ADMIN"].includes(json.data.user.role)) return { state: "forbidden" };
  return { state: "ok", user: json.data.user };
}

function BrandMark({ size = 24, className = "" }: { size?: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/media/brand-mark.png" alt="" width={size} height={size} className={className} />;
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="grid min-h-svh place-items-center px-6 text-center">
      <div className="max-w-sm">
        <BrandMark size={56} className="mx-auto" />
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}

/**
 * The narrow rail at the reading edge: the brand mark, one icon per section,
 * the store settings and the person at the bottom. Labels show as tooltips
 * and are read out by screen readers.
 */
function AdminRail({ user }: { user: SessionUser }) {
  const { t } = useAdmin();
  const pathname = usePathname() ?? "";

  const item = (l: NavItem) => {
    const on = isActive(pathname, l);
    const I = l.icon;
    return (
      <Link
        key={l.href}
        href={l.href}
        aria-label={t(l.label)}
        aria-current={on ? "page" : undefined}
        className={`rail-item group relative grid size-10 place-items-center rounded-xl transition-colors ${
          on ? "bg-haze text-rail shadow-sm dark:bg-brand dark:text-on-brand" : "text-haze/70 hover:bg-white/12 hover:text-haze"
        }`}
      >
        <I className="size-[18px]" aria-hidden />
        {on ? <span aria-hidden className="absolute -end-[7px] top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-brand dark:bg-pale" /> : null}
        <span role="tooltip" className="rail-tip">
          {t(l.label)}
        </span>
      </Link>
    );
  };

  return (
    <aside className="fixed inset-y-0 start-0 z-40 hidden w-[4.5rem] flex-col items-center justify-between overflow-y-auto border-e border-white/10 bg-rail py-5 [scrollbar-width:none] md:flex">
      <div className="flex flex-col items-center gap-6">
        <Link href="/admin" aria-label="DI BARISTA" className="grid size-10 place-items-center rounded-xl bg-haze/12">
          <BrandMark size={26} />
        </Link>
        <nav aria-label={t("Dashboard")} className="flex flex-col items-center gap-1.5">
          {MAIN.map(item)}
        </nav>
      </div>
      <div className="mt-6 flex flex-col items-center gap-3">
        {item(SETTINGS)}
        <span title={user.fullName || user.email} className="grid size-8 place-items-center rounded-full bg-haze text-[11px] font-semibold text-rail" lang="en">
          {initials(user)}
        </span>
      </div>
    </aside>
  );
}

/** Unread contact messages, for the bell. */
function useUnread() {
  const q = useQuery({
    queryKey: ["admin", "messages", "unread-count"],
    queryFn: () => getPage("contact/messages", { status: "NEW", page: 1, limit: 1 }),
    refetchInterval: 60_000,
  });
  return q.data?.meta?.newCount ?? q.data?.meta?.totalDocs ?? 0;
}

function LangSwitch({ className = "" }: { className?: string }) {
  const { lang, setLang } = useAdmin();
  return (
    <button type="button" onClick={() => setLang(lang === "ar" ? "en" : "ar")} lang={lang === "ar" ? "en" : "ar"} className={`text-sm text-ink/80 underline-offset-4 hover:text-ink hover:underline ${className}`}>
      {lang === "ar" ? "English" : "عربي"}
    </button>
  );
}

function ThemeSwitch({ className = "" }: { className?: string }) {
  const { t, theme, setTheme } = useAdmin();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={theme === "dark" ? t("Light mode") : t("Dark mode")}
      className={`items-center gap-1.5 text-sm text-ink/80 hover:text-ink ${className || "inline-flex"}`}
    >
      {theme === "dark" ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
      <span>{theme === "dark" ? t("Day") : t("Night")}</span>
    </button>
  );
}

/**
 * The bar across the top: search (orders), language, theme, the bell (unread
 * messages) and the person's menu. On phones it also opens the sections.
 */
function AdminTopbar({ user, onSignOut }: { user: SessionUser; onSignOut: () => void }) {
  const { t } = useAdmin();
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const unread = useUnread();
  const [menu, setMenu] = useState(false);
  const [account, setAccount] = useState(false);
  const [q, setQ] = useState("");
  const accountRef = useRef<HTMLDivElement>(null);

  // Close both menus on navigation (adjusting state during render, not in an effect)…
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setMenu(false);
    setAccount(false);
  }
  // …and the account menu on an outside click or Escape.
  useEffect(() => {
    if (!account && !menu) return;
    const onDown = (e: MouseEvent) => {
      if (account && !accountRef.current?.contains(e.target as Node)) setAccount(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAccount(false);
      setMenu(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [account, menu]);

  const search = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    router.push(term ? `/admin/orders?q=${encodeURIComponent(term)}` : "/admin/orders");
  };

  const iconBtn =
    "relative grid size-9 place-items-center rounded-lg border border-ink/12 bg-panel text-ink/75 transition-colors hover:border-ink/25 hover:text-ink dark:border-white/10";
  const searchBox = (tall: boolean) => (
    <>
      <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label={t("Search orders")}
        placeholder={t("Order number or customer")}
        className={`${tall ? "h-10" : "h-9"} w-full rounded-lg border border-ink/12 bg-panel ps-9 pe-3 text-sm text-ink placeholder:text-muted focus:border-ink/40 focus:outline-none dark:border-white/10`}
      />
    </>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-ink/10 bg-canvas/90 backdrop-blur-md dark:border-white/8">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          className={`${iconBtn} md:hidden`}
          aria-expanded={menu}
          aria-controls="admin-menu"
          aria-label={t("Menu")}
          onClick={() => setMenu((v) => !v)}
        >
          {menu ? <X className="size-4" aria-hidden /> : <Menu className="size-4" aria-hidden />}
        </button>
        <Link href="/admin" className="md:hidden" aria-label="DI BARISTA">
          <BrandMark size={28} />
        </Link>

        <form role="search" onSubmit={search} className="relative hidden w-full max-w-sm sm:block">
          {searchBox(false)}
        </form>

        <div className="ms-auto flex items-center gap-2 sm:gap-3">
          <LangSwitch className="hidden md:inline" />
          <ThemeSwitch className="hidden md:inline-flex" />
          <Link href="/" target="_blank" rel="noopener" className={`${iconBtn} hidden lg:grid`} title={t("View store")} aria-label={t("View store")}>
            <ExternalLink className="size-4" aria-hidden />
          </Link>
          <Link
            href="/admin/messages?tab=unread"
            className={iconBtn}
            aria-label={unread ? t("{n} unread messages", { n: unread }) : t("No unread messages")}
            title={unread ? t("{n} unread messages", { n: unread }) : t("No unread messages")}
          >
            <Bell className="size-4" aria-hidden />
            {unread > 0 ? (
              <span aria-hidden className="absolute -end-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-semibold text-on-brand tabular-nums">
                {unread > 99 ? "99+" : unread}
              </span>
            ) : null}
          </Link>

          <div ref={accountRef} className="relative">
            <button
              type="button"
              onClick={() => setAccount((v) => !v)}
              aria-expanded={account}
              aria-haspopup="menu"
              aria-label={t("Account")}
              className="flex items-center gap-2 rounded-lg py-1 ps-1 pe-2 transition-colors hover:bg-ink/6"
            >
              <span lang="en" className="grid size-8 place-items-center rounded-lg bg-brand text-xs font-semibold text-on-brand">
                {initials(user)}
              </span>
              <span className="hidden text-start leading-tight lg:block">
                <span className="block max-w-[10rem] truncate text-sm font-semibold">{user.fullName || user.email}</span>
                <span className="block text-xs text-muted">{t(ROLE_LABEL[user.role] ?? user.role)}</span>
              </span>
              <ChevronDown className="size-3.5 text-muted" aria-hidden />
            </button>
            {account ? (
              <div role="menu" className="absolute end-0 top-full mt-2 w-60 overflow-hidden rounded-xl border border-ink/12 bg-canvas shadow-xl dark:border-white/10">
                <div className="border-b border-ink/10 px-4 py-3 dark:border-white/8">
                  <p className="truncate text-sm font-semibold">{user.fullName}</p>
                  <p lang="en" className="truncate text-xs text-muted">
                    {user.email}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-4 py-3 text-sm md:hidden dark:border-white/8">
                  <LangSwitch />
                  <ThemeSwitch />
                </div>
                <Link role="menuitem" href="/" target="_blank" rel="noopener" className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-ink/6">
                  <ExternalLink className="size-4" aria-hidden /> {t("View store")}
                </Link>
                <button role="menuitem" type="button" onClick={onSignOut} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm hover:bg-ink/6">
                  <LogOut className="size-4 rtl:-scale-x-100" aria-hidden /> {t("Sign out")}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {menu ? (
        <nav id="admin-menu" aria-label={t("Dashboard")} className="border-t border-ink/10 px-3 pt-2 pb-4 md:hidden dark:border-white/8">
          <form role="search" onSubmit={search} className="relative mb-2 sm:hidden">
            {searchBox(true)}
          </form>
          {[...MAIN, SETTINGS].map((l) => {
            const I = l.icon;
            const on = isActive(pathname, l);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={on ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-base ${on ? "bg-brand font-semibold text-on-brand" : "hover:bg-ink/6"}`}
              >
                <I className="size-[18px]" aria-hidden /> {t(l.label)}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </header>
  );
}

/** A small in-app toast for push alerts while the dashboard is open. */
function PushToast({ toast, onClose }: { toast: Record<string, string> | null; onClose: () => void }) {
  const { t } = useAdmin();
  if (!toast) return null;
  return (
    <div role="status" className="fixed end-4 bottom-4 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-ink/12 bg-canvas p-4 shadow-xl dark:border-white/10">
      <div className="flex items-start gap-3">
        <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" />
        <div className="min-w-0 flex-1">
          <strong className="block text-sm">{toast.title}</strong>
          {toast.body ? <p className="mt-1 text-sm text-muted">{toast.body}</p> : null}
          {toast.link ? (
            <Link href={toast.link} className="mt-2 inline-block text-sm font-semibold text-accent underline-offset-4 hover:underline" onClick={onClose}>
              {t("Open →")}
            </Link>
          ) : null}
        </div>
        <button type="button" aria-label={t("Close")} onClick={onClose} className="text-muted hover:text-ink">
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const { t } = useAdmin();
  const router = useRouter();
  const queryClient = useQueryClient();
  // false on the server and during hydration, true once running in the browser
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const [toast, setToast] = useState<Record<string, string> | null>(null);

  const session = useQuery({ queryKey: ["admin", "session"], queryFn: loadSession, enabled: hydrated, staleTime: 60_000 });

  useEffect(() => {
    if (session.data?.state === "guest") {
      const next = window.location.pathname + window.location.search;
      router.replace(`/admin/login?next=${encodeURIComponent(next)}`);
    }
  }, [session.data, router]);

  // A push while the dashboard is open: refresh every dashboard query and show a toast
  useEffect(() => {
    if (session.data?.state !== "ok") return;
    let stop: () => void = () => undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    onForegroundPush((data) => {
      queryClient.invalidateQueries({ queryKey: ["admin"] });
      setToast(data);
      clearTimeout(timer);
      timer = setTimeout(() => setToast(null), 8000);
    }).then((fn) => (stop = fn));
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [session.data, queryClient]);

  const signOut = async () => {
    await fetch("/api/admin/logout", { method: "POST" }).catch(() => undefined);
    queryClient.clear();
    router.replace("/admin/login");
  };

  if (!hydrated || session.isPending || session.data?.state === "guest") {
    return (
      <Centered>
        <p className="text-sm text-muted" role="status">
          {t("Checking your access…")}
        </p>
      </Centered>
    );
  }
  if (session.data?.state === "forbidden" || session.error) {
    return (
      <Centered>
        <p className="font-semibold">{t("This account can't open the dashboard.")}</p>
        <button type="button" onClick={signOut} className="ad-btn mt-6">
          {t("Sign in with another account")}
        </button>
      </Centered>
    );
  }
  if (session.data?.state !== "ok") return null;
  const user = session.data.user;

  return (
    <SessionContext.Provider value={user}>
      <a href="#main" className="ad-btn sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50">
        {t("Skip to content")}
      </a>
      <AdminRail user={user} />
      <div className="min-h-svh md:ps-[4.5rem]">
        <AdminTopbar user={user} onSignOut={signOut} />
        <main id="main" className="px-4 pt-6 pb-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[90rem]">{children}</div>
        </main>
      </div>
      <PushToast toast={toast} onClose={() => setToast(null)} />
    </SessionContext.Provider>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 20_000, refetchOnWindowFocus: true, retry: 1 } },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <Shell>{children}</Shell>
    </QueryClientProvider>
  );
}
