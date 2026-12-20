import { clsx, type ClassValue } from "clsx";

export const cn = (...inputs: ClassValue[]) => clsx(inputs);

export function initials(name: string): string {
  return name.replace(/^(Dr\.|د\.)\s*/, "").split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("");
}

export function money(value: number, locale: string, currency = "JOD"): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-JO" : "en-JO", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
}

export function time(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function day(iso: string, locale: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en-GB", opts).format(new Date(iso));
}

/** ISO date (YYYY-MM-DD) in local time — the clinic API works in clinic-local time. */
export function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Saturday-first working week (the clinic is closed on Fridays). */
export function weekStart(d: Date): Date {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 1) % 7));
  return start;
}

export function addDays(d: Date, n: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + n);
  return next;
}

/** Minutes since midnight for an ISO timestamp, used to place calendar blocks. */
export function minutesOfDay(iso: string): number {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
}

export function bpLevel(sys?: number | null, dia?: number | null): "normal" | "elevated" | "high" | "crisis" | null {
  if (sys == null || dia == null) return null;
  if (sys > 180 || dia > 120) return "crisis";
  if (sys >= 130 || dia >= 80) return "high";
  if (sys >= 120) return "elevated";
  return "normal";
}

const SWATCHES: Record<string, string> = {
  teal: "#0d9488", sky: "#0284c7", violet: "#7c3aed", rose: "#e11d48", indigo: "#4f46e5", amber: "#d97706",
  emerald: "#059669", pink: "#db2777", cyan: "#0891b2", lime: "#65a30d", orange: "#ea580c", slate: "#475569",
};

/** The API stores palette names ("sky", "violet"…); map them to hex for inline styles. */
export const swatch = (name: string): string => (name.startsWith("#") ? name : SWATCHES[name] ?? SWATCHES.teal);
