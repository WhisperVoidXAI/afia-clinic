"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, CalendarCheck, ClipboardList, HeartPulse, Pill, ShieldCheck, Stethoscope, UserRound } from "lucide-react";
import { Logo } from "@/components/logo";
import { TopControls } from "@/components/shell";
import { Button, Input, Label } from "@/components/ui";
import { useAuth, useLocale } from "@/lib/providers";

const DEMO = [
  { key: "role_doctor", email: "doctor@afia.dev", icon: Stethoscope },
  { key: "role_receptionist", email: "reception@afia.dev", icon: UserRound },
  { key: "role_admin", email: "admin@afia.dev", icon: ShieldCheck },
] as const;

export default function LoginPage() {
  const { t } = useLocale();
  const { login, user, ready } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("doctor@afia.dev");
  const [password, setPassword] = useState("afia12345");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (ready && user) router.replace("/app");
  }, [ready, user, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(email, password);
      router.push("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col p-6 sm:p-10">
        <div className="flex items-center justify-between"><Logo label={t("brand")} /><TopControls compact /></div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12 animate-fade-up">
          <h1 className="text-3xl font-bold tracking-tight">{t("login_title")}</h1>
          <p className="mt-2 text-muted">{t("login_sub")}</p>
          <form onSubmit={submit} className="mt-8 space-y-4">
            <div><Label htmlFor="email">{t("email")}</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
            <div><Label htmlFor="password">{t("password")}</Label><Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
            {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
            <Button type="submit" size="lg" className="w-full" loading={loading}>{t("sign_in")}<ArrowRight className="size-4 rtl:rotate-180" /></Button>
          </form>
          <p className="mb-3 mt-8 text-xs font-semibold uppercase tracking-wider text-muted">{t("demo_accounts")}</p>
          <div className="grid grid-cols-3 gap-2">
            {DEMO.map(({ key, email: demo, icon: Icon }) => (
              <button key={key} type="button" onClick={() => { setEmail(demo); setPassword("afia12345"); }}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-xs font-medium transition ${email === demo ? "border-brand-400 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-200" : "border-line text-muted hover:border-brand-200"}`}>
                <Icon className="size-5" />{t(key)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 via-teal-700 to-cyan-800 lg:block">
        <div className="bg-grid absolute inset-0 opacity-25" />
        <div className="absolute -end-24 -top-24 size-96 rounded-full bg-cyan-300/25 blur-3xl" />
        <div className="relative flex h-full flex-col justify-center p-14 text-white">
          <h2 className="max-w-md text-5xl font-bold leading-tight">{t("login_side_title")}</h2>
          <p className="mt-4 max-w-md text-lg text-white/75">{t("login_side_sub")}</p>
          <ul className="mt-8 space-y-3">
            {([[CalendarCheck, "login_f1"], [Pill, "login_f2"], [ClipboardList, "login_f3"]] as const).map(([Icon, key]) => (
              <li key={key} className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-xl bg-white/15"><Icon className="size-5" /></span>{t(key)}</li>
            ))}
          </ul>
          <div className="mt-10 max-w-md rounded-3xl bg-white/10 p-5 backdrop-blur">
            <div className="flex items-center gap-3">
              <HeartPulse className="size-6 text-rose-300" />
              <div className="flex-1"><p className="text-sm font-semibold">BP 150/95 · HR 104</p><p className="text-xs text-white/70">Hypertension stage 2 · Tachycardia</p></div>
              <span className="rounded-full bg-rose-500/90 px-2.5 py-1 text-xs font-semibold">Alert</span>
            </div>
            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/10 p-3 text-sm">
              <Pill className="size-5 text-amber-300" />Warfarin + Ibuprofen → <b className="text-amber-200">major bleeding risk</b>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
