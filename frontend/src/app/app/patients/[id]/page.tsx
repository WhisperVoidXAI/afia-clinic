"use client";

import Link from "next/link";
import { use, useState } from "react";
import { Activity, AlertTriangle, CalendarPlus, Droplet, FileText, FlaskConical, HeartPulse, Mail, MapPin, Phone, Pill, Receipt, Shield, Thermometer, Wind } from "lucide-react";
import { VitalsLines } from "@/components/charts";
import { Drawer, InvoiceBadge } from "@/components/status";
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Skeleton } from "@/components/ui";
import { useLocale } from "@/lib/providers";
import type { PatientProfile, Vitals } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { bpLevel, cn, day, money, time, swatch } from "@/lib/utils";
import { BookingForm } from "../../calendar/booking";

type Tab = "overview" | "visits" | "labs" | "billing";
const bpTone = { normal: "text-emerald-600", elevated: "text-amber-600", high: "text-rose-600", crisis: "text-rose-700" } as const;

function VitalTile({ icon, label, value, unit, tone }: { icon: React.ReactNode; label: string; value: React.ReactNode; unit?: string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-line p-3">
      <p className="flex items-center gap-1.5 text-xs text-muted">{icon}{label}</p>
      <p className={cn("mt-1 text-xl font-bold tabular-nums", tone)}>{value ?? "—"}<span className="ms-1 text-xs font-normal text-muted">{value != null && unit}</span></p>
    </div>
  );
}

export default function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t, locale } = useLocale();
  const { data: p, error, loading, reload } = useApi<PatientProfile>(`/api/patients/${id}`);
  const [tab, setTab] = useState<Tab>("overview");
  const [booking, setBooking] = useState(false);

  if (error) return <ErrorState title={t("error_title")} message={error} onRetry={reload} retry={t("retry")} />;
  if (loading || !p) return <div className="space-y-6"><Skeleton className="h-44" /><Skeleton className="h-96" /></div>;

  const v: Vitals = p.latest_vitals;
  const bp = bpLevel(v.bp_systolic, v.bp_diastolic);
  const bmi = v.weight && v.height ? Math.round((v.weight / (v.height / 100) ** 2) * 10) / 10 : null;
  const history = p.vitals_history.map((h) => ({ label: day(h.date, locale, { day: "numeric", month: "short" }), sys: h.bp_systolic ?? null, dia: h.bp_diastolic ?? null, hr: h.heart_rate ?? null }));
  const cur = (n: number) => money(n, locale);

  return (
    <div className="space-y-6">
      <Card className="relative overflow-hidden p-6">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-500 to-cyan-500" />
        <div className="flex flex-wrap items-start gap-5">
          <Avatar name={p.name} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{p.name}</h1>
              <Badge tone="brand">{p.mrn}</Badge>
              {p.blood_type && <Badge tone="red"><Droplet className="size-3" /><bdi dir="ltr">{p.blood_type}</bdi></Badge>}
            </div>
            <p className="mt-1 text-sm text-muted">{p.gender === "Female" ? t("female") : t("male")} · {p.age} {t("years")} · {day(p.date_of_birth, locale)}</p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
              <span className="flex items-center gap-1.5" dir="ltr"><Phone className="size-3.5" />{p.phone}</span>
              {p.email && <span className="flex items-center gap-1.5"><Mail className="size-3.5" />{p.email}</span>}
              {p.insurance && <span className="flex items-center gap-1.5"><Shield className="size-3.5" />{p.insurance}</span>}
              {p.address && <span className="flex items-center gap-1.5"><MapPin className="size-3.5" />{p.address}</span>}
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Button onClick={() => setBooking(true)}><CalendarPlus className="size-4" />{t("new_appointment")}</Button>
            {p.balance_due > 0 && <p className="text-sm text-rose-600">{t("balance_due")}: <b>{cur(p.balance_due)}</b></p>}
          </div>
        </div>
        <div className={cn("mt-5 flex flex-wrap items-center gap-2 rounded-2xl p-3", p.allergies.length ? "bg-rose-50 dark:bg-rose-500/10" : "bg-surface-2")}>
          <AlertTriangle className={cn("size-5", p.allergies.length ? "text-rose-600" : "text-muted")} />
          <span className="text-sm font-semibold">{t("allergy_alert")}:</span>
          {p.allergies.length ? p.allergies.map((a) => <Badge key={a} tone="red">{a}</Badge>) : <span className="text-sm text-muted">{t("no_known_allergies")}</span>}
        </div>
      </Card>

      <div className="flex gap-1 rounded-2xl border border-line bg-surface p-1">
        {([["overview", Activity], ["visits", FileText], ["labs", FlaskConical], ["billing", Receipt]] as const).map(([key, Icon]) => (
          <button key={key} onClick={() => setTab(key)} className={cn("flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium transition", tab === key ? "bg-brand-600 text-white shadow-glow" : "text-muted hover:text-ink")}>
            <Icon className="size-4" />{t(key)}
            {key === "visits" && <span className="text-xs opacity-70">{p.visits.length}</span>}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid gap-6 xl:grid-cols-3">
          <div className="space-y-6 xl:col-span-2">
            <Card>
              <CardHeader title={t("latest_vitals")} subtitle={p.latest_vitals.date ? day(p.latest_vitals.date, locale) : undefined} icon={<HeartPulse className="size-5" />} />
              <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4 sm:p-6">
                <VitalTile icon={<HeartPulse className="size-3.5" />} label={t("bp")} value={v.bp_systolic ? `${v.bp_systolic}/${v.bp_diastolic}` : null} unit="mmHg" tone={bp ? bpTone[bp] : undefined} />
                <VitalTile icon={<Activity className="size-3.5" />} label={t("hr")} value={v.heart_rate} unit="bpm" />
                <VitalTile icon={<Thermometer className="size-3.5" />} label={t("temp")} value={v.temperature} unit="°C" tone={(v.temperature ?? 0) >= 38 ? "text-rose-600" : undefined} />
                <VitalTile icon={<Wind className="size-3.5" />} label={t("spo2")} value={v.spo2} unit="%" tone={(v.spo2 ?? 100) < 94 ? "text-rose-600" : undefined} />
                <VitalTile icon={<Activity className="size-3.5" />} label={t("weight")} value={v.weight} unit="kg" />
                <VitalTile icon={<Activity className="size-3.5" />} label={t("height")} value={v.height} unit="cm" />
                <VitalTile icon={<Activity className="size-3.5" />} label={t("bmi")} value={bmi} tone={bmi && bmi >= 30 ? "text-amber-600" : undefined} />
                <VitalTile icon={<Droplet className="size-3.5" />} label={t("glucose")} value={v.glucose} unit="mg/dL" tone={(v.glucose ?? 0) > 180 ? "text-rose-600" : undefined} />
              </div>
            </Card>
            {history.length > 1 && (
              <Card>
                <CardHeader title={t("vitals_trend")} icon={<Activity className="size-5" />} />
                <div className="p-3 sm:p-5"><VitalsLines data={history} series={[{ key: "sys", name: "SYS", color: "#e11d48" }, { key: "dia", name: "DIA", color: "#f59e0b" }, { key: "hr", name: t("hr"), color: "#0d9488" }]} /></div>
              </Card>
            )}
          </div>
          <div className="space-y-6">
            <Card>
              <CardHeader title={t("conditions")} icon={<FileText className="size-5" />} />
              <div className="flex flex-wrap gap-2 p-5 sm:p-6">{p.conditions.length ? p.conditions.map((c) => <Badge key={c} tone="amber">{c}</Badge>) : <span className="text-sm text-muted">—</span>}</div>
            </Card>
            <Card>
              <CardHeader title={t("medications")} icon={<Pill className="size-5" />} />
              <ul className="space-y-2 p-5 sm:p-6">{p.medications.length ? p.medications.map((m) => <li key={m} className="flex items-center gap-2 text-sm"><Pill className="size-4 text-brand-500" />{m}</li>) : <span className="text-sm text-muted">—</span>}</ul>
            </Card>
            <Card>
              <CardHeader title={t("upcoming")} icon={<CalendarPlus className="size-5" />} />
              <ul className="space-y-2 p-5 sm:p-6">
                {p.upcoming.length === 0 && <span className="text-sm text-muted">—</span>}
                {p.upcoming.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-xl border border-line p-3 text-sm">
                    <span className="h-8 w-1 rounded-full" style={{ background: swatch(a.doctor_color) }} />
                    <div className="flex-1"><p className="font-semibold">{day(a.starts_at, locale, { weekday: "short", day: "numeric", month: "short" })} · {time(a.starts_at, locale)}</p><p className="text-xs text-muted">{a.doctor_name} · {a.service}</p></div>
                  </li>
                ))}
              </ul>
            </Card>
            {p.emergency_contact && <Card className="p-5 text-sm"><p className="text-xs text-muted">{t("emergency")}</p><p className="mt-1 font-medium">{p.emergency_contact}</p></Card>}
          </div>
        </div>
      )}

      {tab === "visits" && (
        <div className="space-y-3">
          {p.visits.length === 0 && <EmptyState icon={<FileText className="size-5" />} title={t("no_visits")} />}
          {p.visits.map((visit) => (
            <Link key={visit.id} href={`/app/visits/${visit.id}`} className="block">
              <Card className="p-5 transition hover:border-brand-300 hover:shadow-lg">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="font-semibold">{day(visit.started_at, locale)}</p>
                  <span className="text-sm text-muted">{visit.doctor_name}</span>
                  <Badge tone={visit.signed_at ? "green" : "amber"}>{visit.signed_at ? t("signed") : t("draft")}</Badge>
                  <div className="ms-auto flex flex-wrap gap-1">{visit.diagnoses.map((d) => <Badge key={d.code} tone="brand">{d.code}</Badge>)}</div>
                </div>
                <p className="mt-2 text-sm"><b>{visit.chief_complaint}</b>{visit.assessment && <span className="text-muted"> — {visit.assessment}</span>}</p>
                {visit.prescriptions.length > 0 && <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><Pill className="size-3.5" />{visit.prescriptions.map((r) => `${r.drug} ${r.dose}`).join(" · ")}</p>}
              </Card>
            </Link>
          ))}
        </div>
      )}

      {tab === "labs" && (
        <Card className="overflow-x-auto">
          {p.labs.length === 0 ? <div className="p-6"><EmptyState icon={<FlaskConical className="size-5" />} title={t("no_labs")} /></div> : (
            <table className="w-full min-w-[600px] text-sm">
              <thead className="bg-surface-2/60 text-xs uppercase tracking-wider text-muted"><tr>{(["test", "result", "range", "taken"] as const).map((c) => <th key={c} className="px-4 py-3 text-start font-medium">{t(c)}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {p.labs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 font-medium">{l.test}</td>
                    <td className="px-4 py-3"><span className={cn("font-semibold tabular-nums", l.flag === "high" && "text-rose-600", l.flag === "low" && "text-sky-600")}>{l.value} {l.unit}</span>
                      {l.flag !== "normal" && <Badge tone={l.flag === "high" ? "red" : "brand"} className="ms-2">{t(`flag_${l.flag}` as "flag_high")}</Badge>}</td>
                    <td className="px-4 py-3 tabular-nums text-muted">{l.low ?? "–"} – {l.high ?? "–"}</td>
                    <td className="px-4 py-3 text-muted">{day(l.taken_at, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "billing" && (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm">
            <thead className="bg-surface-2/60 text-xs uppercase tracking-wider text-muted"><tr>{(["invoice", "issued", "due", "total", "col_status"] as const).map((c) => <th key={c} className="px-4 py-3 text-start font-medium">{t(c)}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {p.invoices.map((i) => (
                <tr key={i.id}><td className="px-4 py-3 font-medium">{i.number}</td><td className="px-4 py-3 text-muted">{day(i.issued_at, locale)}</td><td className="px-4 py-3 text-muted">{day(i.due_at, locale)}</td><td className="px-4 py-3 font-semibold tabular-nums">{cur(i.total)}</td><td className="px-4 py-3"><InvoiceBadge status={i.status} /></td></tr>
              ))}
            </tbody>
          </table>
          {p.invoices.length === 0 && <div className="p-6"><EmptyState icon={<Receipt className="size-5" />} title={t("no_invoices")} /></div>}
        </Card>
      )}

      <Drawer open={booking} onClose={() => setBooking(false)} title={t("book_title")}>
        {booking && <BookingForm initialDate={new Date()} initialPatient={{ id: p.id, mrn: p.mrn, name: p.name, gender: p.gender, age: p.age, phone: p.phone, last_visit: null, next_appointment: null, conditions: p.conditions, allergies: p.allergies, status: "active" }} onBooked={() => { setBooking(false); reload(); }} />}
      </Drawer>
    </div>
  );
}
