"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, tokenStore } from "./api";
import { dictionaries, type DictKey, type Locale } from "./i18n-dict";
import type { User } from "./types";

// ── Locale (Arabic / English, RTL) ─────────────────────────────────────
interface LocaleCtx { locale: Locale; dir: "rtl" | "ltr"; t: (key: DictKey) => string; toggle: () => void }
const LocaleContext = createContext<LocaleCtx | null>(null);

// ── Theme (light / dark) ───────────────────────────────────────────────
interface ThemeCtx { dark: boolean; toggle: () => void }
const ThemeContext = createContext<ThemeCtx | null>(null);

// ── Auth ───────────────────────────────────────────────────────────────
interface AuthCtx { user: User | null; ready: boolean; login: (email: string, password: string) => Promise<User>; logout: () => void }
const AuthContext = createContext<AuthCtx | null>(null);

export function Providers({ children }: { children: React.ReactNode }) {
  const [locale, setLocale] = useState<Locale>("en");
  const [dark, setDark] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem("afia.locale") as Locale | null;
    setLocale(saved ?? (navigator.language.startsWith("ar") ? "ar" : "en"));
    const theme = window.localStorage.getItem("afia.theme");
    setDark(theme ? theme === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (tokenStore.get()) {
      api<User>("/api/auth/me").then(setUser).catch(() => tokenStore.clear()).finally(() => setReady(true));
    } else {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const toggleLocale = useCallback(() => {
    setLocale((current) => {
      const next = current === "ar" ? "en" : "ar";
      window.localStorage.setItem("afia.locale", next);
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setDark((current) => {
      window.localStorage.setItem("afia.theme", current ? "light" : "dark");
      return !current;
    });
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await api<{ access_token: string; user: User }>("/api/auth/login", { method: "POST", json: { email, password } });
    tokenStore.set(data.access_token);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    window.location.href = "/login";
  }, []);

  const localeValue = useMemo<LocaleCtx>(() => ({
    locale, dir: locale === "ar" ? "rtl" : "ltr", t: (key) => dictionaries[locale][key] ?? key, toggle: toggleLocale,
  }), [locale, toggleLocale]);

  return (
    <LocaleContext.Provider value={localeValue}>
      <ThemeContext.Provider value={{ dark, toggle: toggleTheme }}>
        <AuthContext.Provider value={{ user, ready, login, logout }}>{children}</AuthContext.Provider>
      </ThemeContext.Provider>
    </LocaleContext.Provider>
  );
}

function use<T>(ctx: React.Context<T | null>, name: string): T {
  const value = useContext(ctx);
  if (!value) throw new Error(`${name} must be used inside <Providers>`);
  return value;
}

export const useLocale = () => use(LocaleContext, "useLocale");
export const useTheme = () => use(ThemeContext, "useTheme");
export const useAuth = () => use(AuthContext, "useAuth");
