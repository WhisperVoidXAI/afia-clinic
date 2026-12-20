"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarDays, Languages, LayoutDashboard, LogOut, Menu, Moon, Receipt, ScrollText, Search, ShieldCheck, Stethoscope, Sun, Users, X } from "lucide-react";
import { useAuth, useLocale, useTheme } from "@/lib/providers";
import type { DictKey } from "@/lib/i18n-dict";
import { cn } from "@/lib/utils";
import { Avatar } from "./ui";
import { Logo } from "./logo";

interface NavItem { href: string; label: DictKey; icon: React.ComponentType<{ className?: string }>; roles?: string[] }
const NAV: { section: DictKey; items: NavItem[] }[] = [
  { section: "nav_main", items: [
    { href: "/app", label: "nav_overview", icon: LayoutDashboard },
    { href: "/app/calendar", label: "nav_calendar", icon: CalendarDays },
    { href: "/app/patients", label: "nav_patients", icon: Users },
    { href: "/app/billing", label: "nav_billing", icon: Receipt },
  ] },
  { section: "nav_admin", items: [{ href: "/app/audit", label: "nav_audit", icon: ScrollText, roles: ["admin"] }] },
];

export function TopControls({ compact }: { compact?: boolean }) {
  const { t, toggle } = useLocale();
  const { dark, toggle: toggleTheme } = useTheme();
  return (
    <div className="flex items-center gap-1">
      <button onClick={toggle} className="flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-muted transition hover:bg-surface-2 hover:text-ink" aria-label="Language">
        <Languages className="size-4" />{!compact && <span>{t("switch_lang")}</span>}
      </button>
      <button onClick={toggleTheme} className="grid size-9 place-items-center rounded-xl text-muted transition hover:bg-surface-2 hover:text-ink" aria-label={t("theme")}>
        {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </button>
    </div>
  );
}

const roleKey = { doctor: "role_doctor", receptionist: "role_receptionist", admin: "role_admin" } as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, ready, logout } = useAuth();
  const { t, locale } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    if (ready && !user) router.replace("/");
  }, [ready, user, router]);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  if (!ready || !user) return <div className="grid min-h-screen place-items-center"><Logo className="animate-pulse" /></div>;

  const sidebar = (
    <aside className="flex h-full flex-col gap-6 p-5">
      <Link href="/app"><Logo label={t("brand")} /></Link>
      <nav className="flex-1 space-y-6">
        {NAV.map((group) => {
          const items = group.items.filter((i) => !i.roles || i.roles.includes(user.role));
          if (!items.length) return null;
          return (
            <div key={group.section}>
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted/80">{t(group.section)}</p>
              <ul className="space-y-1">
                {items.map(({ href, label, icon: Icon }) => {
                  const active = href === "/app" ? pathname === "/app" : pathname.startsWith(href);
                  return (
                    <li key={href}>
                      <Link href={href} className={cn("group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                        active ? "bg-brand-600 text-white shadow-glow" : "text-muted hover:bg-surface-2 hover:text-ink")}>
                        <Icon className={cn("size-[18px]", active ? "text-white" : "text-muted group-hover:text-brand-500")} />{t(label)}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="rounded-2xl bg-gradient-to-br from-brand-600 to-cyan-700 p-4 text-white">
        <Stethoscope className="size-5 text-brand-200" />
        <p className="mt-2 text-sm font-semibold">{t("ai_assistant")}</p>
        <p className="mt-1 text-xs leading-relaxed text-white/75">{t("login_f2")}</p>
      </div>
      <div className="flex items-center gap-3 rounded-2xl border border-line p-3">
        <Avatar name={user.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{user.name}</p>
          <p className="flex items-center gap-1 truncate text-xs text-muted"><ShieldCheck className="size-3" />{t(roleKey[user.role])}{user.specialty ? ` · ${user.specialty}` : ""}</p>
        </div>
        <button onClick={logout} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-rose-500" aria-label={t("nav_logout")} title={t("nav_logout")}>
          <LogOut className="size-4 rtl:rotate-180" />
        </button>
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen">
      <div className="fixed inset-y-0 start-0 z-30 hidden w-72 border-e border-line bg-surface lg:block">{sidebar}</div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 start-0 w-72 animate-fade-up bg-surface">
            <button className="absolute end-3 top-5 grid size-9 place-items-center rounded-xl text-muted" onClick={() => setOpen(false)} aria-label={t("close")}><X className="size-5" /></button>
            {sidebar}
          </div>
        </div>
      )}
      <div className="lg:ps-72">
        <header className="glass sticky top-0 z-20 border-b border-line">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-8">
            <button className="grid size-9 place-items-center rounded-xl text-muted hover:bg-surface-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Menu"><Menu className="size-5" /></button>
            <form className="relative max-w-md flex-1" onSubmit={(e) => { e.preventDefault(); router.push(`/app/patients?q=${encodeURIComponent(query)}`); }}>
              <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("search_placeholder")}
                className="h-10 w-full rounded-xl border border-line bg-surface-2/60 ps-10 pe-3 text-sm outline-none transition focus:border-brand-400 focus:bg-surface focus:ring-4 focus:ring-brand-500/15" />
            </form>
            {now && (
              <div className="ms-auto hidden text-end text-xs leading-tight text-muted md:block">
                <p className="font-semibold text-ink">{new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).format(now)}</p>
                <p>{new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en-GB", { hour: "2-digit", minute: "2-digit" }).format(now)}</p>
              </div>
            )}
            <div className="ms-auto md:ms-2"><TopControls /></div>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] animate-fade-up px-4 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
