"use client";

import Link from "next/link";
import { Activity, AlertCircle, CalendarClock, CheckCircle2, Clock, PieChart as PieIcon, TrendingDown, TrendingUp, UserPlus, Users, Wallet } from "lucide-react";
import { AreaTrend, Donut, PALETTE } from "@/components/charts";
import { AppointmentBadge } from "@/components/status";
import { Avatar, Card, CardHeader, EmptyState, ErrorState, ProgressBar, Skeleton, StatCard } from "@/components/ui";
import { useAuth, useLocale } from "@/lib/providers";
import type { Dashboard } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { cn, day, money, time, swatch } from "@/lib/utils";

export default function OverviewPage() {
  const { t, locale } = useLocale();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi<Dashboard>("/api/dashboard");

  if (error) return <ErrorState title={t("error_title")} message={error} onRetry={reload} retry={t("retry")} />;
  if (loading || !data) {
    return <div className="space-y-6"><Skeleton className="h-16 w-96" /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-36" />)}</div><Skeleton className="h-80" /></div>;
  }
  const k = data.kpis;
  const cur = (v: number) => money(v, locale, data.currency);
  const trend = data.appointments_per_day.filter((d) => new Date(`${d.date}T12:00:00`).getDay() !== 5).map((d) => ({ label: day(d.date, locale, { day: "numeric", month: "short" }), value: d.count }));
  const services = data.revenue_by_service.slice(0, 6);
  const serviceTotal = services.reduce((a, s) => a + s.revenue, 0);
  const up = (k.revenue_change ?? 0) >= 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("greeting")}, {user?.name.split(" ").slice(0, 2).join(" ")}</h1>
          <p className="mt-1 text-muted">{t("overview_sub")}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("kpi_today")} value={k.appointments_today} icon={<CalendarClock className="size-5" />} hint={`${k.completed_today} ${t("kpi_completed")}`} />
        <StatCard label={t("kpi_patients")} value={k.patients_total} icon={<Users className="size-5" />} tone="green" hint={<span className="flex items-center gap-1"><UserPlus className="size-3" />{k.new_patients_month} {t("kpi_new")}</span>} />
        <StatCard label={t("kpi_revenue")} value={cur(k.revenue_month)} icon={<Wallet className="size-5" />} tone="amber"
          hint={k.revenue_change != null && <span className={cn("flex items-center gap-1 font-medium", up ? "text-emerald-600" : "text-rose-600")}>{up ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}{up ? "+" : ""}{k.revenue_change}% {t("kpi_vs_last")}</span>} />
        <StatCard label={t("kpi_noshow")} value={`${k.no_show_rate}%`} icon={<AlertCircle className="size-5" />} tone="rose" hint={`${cur(k.outstanding)} ${t("kpi_outstanding")}`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={t("appts_14")} icon={<Activity className="size-5" />} />
          <div className="p-3 sm:p-5"><AreaTrend data={trend} /></div>
        </Card>
        <Card>
          <CardHeader title={t("revenue_service")} icon={<PieIcon className="size-5" />} />
          <div className="relative px-5"><Donut data={services.map((s) => ({ name: s.service, value: s.revenue }))} format={cur} />
            <div className="pointer-events-none absolute inset-0 grid place-items-center"><div className="text-center"><p className="text-xs text-muted">{t("total")}</p><p className="font-bold">{cur(serviceTotal)}</p></div></div>
          </div>
          <ul className="space-y-2 px-5 pb-5 sm:px-6">
            {services.map((s, i) => (
              <li key={s.service} className="flex items-center gap-2 text-sm">
                <span className="size-2.5 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
                <span className="flex-1 truncate">{s.service}</span><span className="font-medium tabular-nums">{Math.round((100 * s.revenue) / (serviceTotal || 1))}%</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title={t("live_queue")} subtitle={`${data.queue.length}`} icon={<Clock className="size-5" />} />
          <ul className="space-y-2 p-5 sm:p-6">
            {data.queue.length === 0 && <EmptyState icon={<CheckCircle2 className="size-5" />} title={t("queue_empty")} />}
            {data.queue.map((a) => (
              <li key={a.id}>
                <Link href={a.visit_id ? `/app/visits/${a.visit_id}` : `/app/patients/${a.patient_id}`} className="flex items-center gap-3 rounded-2xl border border-line p-3 transition hover:border-brand-300">
                  <span className="relative"><Avatar name={a.patient_name} />{a.status === "in_progress" && <span className="absolute -end-0.5 -top-0.5 size-3 animate-pulse rounded-full bg-brand-500 ring-2 ring-surface" />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{a.patient_name}</p>
                    <p className="truncate text-xs text-muted">{a.doctor_name} · {a.service}</p>
                  </div>
                  <div className="text-end">
                    <AppointmentBadge status={a.status} />
                    <p className={cn("mt-1 text-xs tabular-nums", (a.waiting_min ?? 0) > 20 ? "font-semibold text-rose-600" : "text-muted")}>{a.waiting_min}′ {a.status === "in_progress" ? "" : t("waiting")}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title={t("doctors_today")} icon={<Users className="size-5" />} />
          <ul className="space-y-3 p-5 sm:p-6">
            {data.doctors.map((d) => (
              <li key={d.id} className="rounded-2xl border border-line p-3">
                <div className="flex items-center gap-3">
                  <div className="grid size-9 place-items-center rounded-full text-xs font-bold text-white" style={{ background: swatch(d.color) }}>{d.name.replace("Dr. ", "").split(" ").map((p) => p[0]).join("")}</div>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{d.name}</p><p className="truncate text-xs text-muted">{d.specialty}</p></div>
                  <span className={cn("flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", d.status === "available" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300")}>
                    <span className={cn("size-1.5 rounded-full", d.status === "available" ? "bg-emerald-500" : "bg-amber-500")} />{t(d.status)}
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-3 text-xs text-muted">
                  <span>{t("utilization")}</span><ProgressBar value={d.utilization} className="flex-1" /><span className="tabular-nums">{d.utilization}%</span>
                </div>
                {d.next && <p className="mt-1.5 text-xs text-muted">{t("next_at")}: <b className="text-ink">{time(d.next, locale)}</b> · {d.appointments_today} {t("today").toLowerCase()}</p>}
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title={t("todays_schedule")} subtitle={`${data.today.length}`} icon={<CalendarClock className="size-5" />} action={<Link href="/app/calendar" className="text-xs font-semibold text-brand-600 dark:text-brand-300">{t("nav_calendar")}</Link>} />
          <ol className="scrollbar-thin max-h-[460px] space-y-1 overflow-y-auto p-5 sm:p-6">
            {data.today.length === 0 && <EmptyState icon={<CalendarClock className="size-5" />} title={t("no_appointments")} />}
            {data.today.map((a) => (
              <li key={a.id} className={cn("flex items-center gap-3 rounded-xl p-2", a.status === "cancelled" && "opacity-50")}>
                <span className="w-12 text-xs font-semibold tabular-nums text-muted">{time(a.starts_at, locale)}</span>
                <span className="h-8 w-1 rounded-full" style={{ background: swatch(a.doctor_color) }} />
                <div className="min-w-0 flex-1"><Link href={`/app/patients/${a.patient_id}`} className="block truncate text-sm font-medium hover:text-brand-600">{a.patient_name}</Link><p className="truncate text-xs text-muted">{a.service}</p></div>
                <AppointmentBadge status={a.status} />
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
