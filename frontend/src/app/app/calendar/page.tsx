"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, Clock, FileText, Stethoscope } from "lucide-react";
import { AppointmentBadge, Drawer } from "@/components/status";
import { Button, Card, ErrorState, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth, useLocale } from "@/lib/providers";
import type { Appointment, AppointmentStatus, User } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { addDays, cn, day, isoDate, minutesOfDay, time, weekStart, swatch } from "@/lib/utils";
import { BookingForm } from "./booking";

const OPEN = 8;
const CLOSE = 18;
const HOUR_PX = 104;

const ACTIONS: Partial<Record<AppointmentStatus, { to: AppointmentStatus; label: "check_in" | "start" | "cancel" | "no_show"; clinician?: boolean; variant?: "primary" | "secondary" | "danger" }[]>> = {
  scheduled: [{ to: "checked_in", label: "check_in" }, { to: "no_show", label: "no_show", variant: "secondary" }, { to: "cancelled", label: "cancel", variant: "danger" }],
  checked_in: [{ to: "in_progress", label: "start", clinician: true }, { to: "cancelled", label: "cancel", variant: "danger" }],
};

export default function CalendarPage() {
  const { t, locale } = useLocale();
  const { user } = useAuth();
  const [anchor, setAnchor] = useState(() => weekStart(new Date()));
  // doctors start on their own schedule; reception and admins see everyone
  const [doctor, setDoctor] = useState<number | "">(() => (user?.role === "doctor" ? user.id : ""));
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [booking, setBooking] = useState<Date | null>(null);
  const [busy, setBusy] = useState(false);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(anchor, i)).filter((d) => d.getDay() !== 5), [anchor]);
  const { data: doctors } = useApi<User[]>("/api/doctors");
  const query = `/api/appointments?start=${isoDate(anchor)}&end=${isoDate(addDays(anchor, 7))}${doctor ? `&doctor_id=${doctor}` : ""}`;
  const { data, error, reload, setData } = useApi<Appointment[]>(query);
  const todayIso = isoDate(new Date());
  const clinician = user?.role === "doctor" || user?.role === "admin";

  async function changeStatus(a: Appointment, status: AppointmentStatus) {
    setBusy(true);
    try {
      const updated = await api<Appointment>(`/api/appointments/${a.id}/status`, { method: "POST", json: { status } });
      setData((list) => list?.map((x) => (x.id === updated.id ? updated : x)) ?? null);
      setSelected(updated);
    } finally {
      setBusy(false);
    }
  }

  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="me-auto text-2xl font-bold tracking-tight sm:text-3xl">{t("calendar_title")}</h1>
        <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
          <button onClick={() => setAnchor(addDays(anchor, -7))} className="grid size-8 place-items-center rounded-lg hover:bg-surface-2" aria-label={t("prev")}><ChevronLeft className="size-4 rtl:rotate-180" /></button>
          <button onClick={() => setAnchor(weekStart(new Date()))} className="rounded-lg px-3 py-1 text-sm font-medium hover:bg-surface-2">{t("today")}</button>
          <button onClick={() => setAnchor(addDays(anchor, 7))} className="grid size-8 place-items-center rounded-lg hover:bg-surface-2" aria-label={t("next")}><ChevronRight className="size-4 rtl:rotate-180" /></button>
        </div>
        <p className="text-sm font-medium text-muted">{day(isoDate(days[0]), locale, { day: "numeric", month: "short" })} – {day(isoDate(days[days.length - 1]), locale)}</p>
        <Select value={doctor} onChange={(e) => setDoctor(e.target.value ? Number(e.target.value) : "")}>
          <option value="">{t("all_doctors")}</option>{doctors?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Button onClick={() => setBooking(new Date())}><CalendarPlus className="size-4" />{t("new_appointment")}</Button>
      </div>

      <div className="flex flex-wrap gap-3">
        {doctors?.map((d) => <span key={d.id} className="flex items-center gap-1.5 text-xs text-muted"><span className="size-2.5 rounded-full" style={{ background: swatch(d.color) }} />{d.name}</span>)}
      </div>

      {error && <ErrorState title={t("error_title")} message={error} onRetry={reload} retry={t("retry")} />}
      <Card className="overflow-hidden">
        <div className="scrollbar-thin overflow-x-auto">
          <div className={doctor ? "min-w-[760px]" : "min-w-[1100px]"}>
            <div className="grid border-b border-line" style={{ gridTemplateColumns: `64px repeat(${days.length}, 1fr)` }}>
              <div />
              {days.map((d) => {
                const iso = isoDate(d);
                return (
                  <div key={iso} className={cn("border-s border-line px-3 py-3 text-center", iso === todayIso && "bg-brand-50/60 dark:bg-brand-500/10")}>
                    <p className="text-xs uppercase text-muted">{day(iso, locale, { weekday: "short" })}</p>
                    <p className={cn("mx-auto mt-1 grid size-8 place-items-center rounded-full text-lg font-bold", iso === todayIso && "bg-brand-600 text-white")}>{d.getDate()}</p>
                  </div>
                );
              })}
            </div>
            <div className="scrollbar-thin relative grid max-h-[70vh] overflow-y-auto" style={{ gridTemplateColumns: `64px repeat(${days.length}, 1fr)` }}>
              <div>
                {Array.from({ length: CLOSE - OPEN }, (_, i) => (
                  <div key={i} className="relative text-end text-[11px] text-muted" style={{ height: HOUR_PX }}><span className="absolute -top-2 end-2">{String(OPEN + i).padStart(2, "0")}:00</span></div>
                ))}
              </div>
              {days.map((d) => {
                const iso = isoDate(d);
                const items = (data ?? []).filter((a) => a.starts_at.startsWith(iso));
                return (
                  <div key={iso} className={cn("relative border-s border-line", iso === todayIso && "bg-brand-50/30 dark:bg-brand-500/5")} style={{ height: (CLOSE - OPEN) * HOUR_PX }}
                    onDoubleClick={() => d >= new Date(new Date().toDateString()) && setBooking(d)}>
                    {Array.from({ length: CLOSE - OPEN }, (_, i) => <div key={i} className="border-b border-dashed border-line/70" style={{ height: HOUR_PX }} />)}
                    {iso === todayIso && nowMinutes >= OPEN * 60 && nowMinutes <= CLOSE * 60 && (
                      <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: ((nowMinutes - OPEN * 60) / 60) * HOUR_PX }}>
                        <span className="-ms-1 size-2.5 rounded-full bg-rose-500" /><span className="h-0.5 flex-1 bg-rose-500" />
                      </div>
                    )}
                    {items.map((a) => {
                      const top = ((minutesOfDay(a.starts_at) - OPEN * 60) / 60) * HOUR_PX;
                      const height = Math.max(22, ((minutesOfDay(a.ends_at) - minutesOfDay(a.starts_at)) / 60) * HOUR_PX - 3);
                      const faded = a.status === "cancelled" || a.status === "no_show";
                      // one lane per doctor when showing everyone, so parallel appointments never overlap
                      const lanes = doctor ? 1 : Math.max(1, doctors?.length ?? 1);
                      const lane = doctor ? 0 : Math.max(0, doctors?.findIndex((d) => d.id === a.doctor_id) ?? 0);
                      return (
                        <button key={a.id} onClick={() => setSelected(a)} title={`${a.patient_name} · ${a.service}`}
                          className={cn("absolute overflow-hidden rounded-lg border-s-4 px-2 py-1 text-start text-[11px] leading-tight shadow-sm transition hover:z-20 hover:shadow-md", faded && "opacity-45 line-through")}
                          style={{ top, height, insetInlineStart: `calc(${(lane * 100) / lanes}% + 2px)`, width: `calc(${100 / lanes}% - 4px)`, borderColor: swatch(a.doctor_color), background: `color-mix(in oklab, ${swatch(a.doctor_color)} 14%, var(--surface))` }}>
                          <p className="flex items-center gap-1.5 truncate">
                            {(a.status === "checked_in" || a.status === "in_progress") && (
                              <span className={cn("size-1.5 shrink-0 rounded-full", a.status === "in_progress" ? "bg-brand-500" : "bg-amber-500")} />
                            )}
                            {height < 40 && <span className="tabular-nums text-muted">{time(a.starts_at, locale)}</span>}
                            <span className="truncate font-semibold text-ink">{lanes > 2 ? a.patient_name.split(" ")[0] : a.patient_name}</span>
                          </p>
                          {height >= 40 && <p className="mt-0.5 truncate text-muted">{time(a.starts_at, locale)}{lanes === 1 && ` · ${a.service}`}</p>}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      <Drawer open={!!selected} onClose={() => setSelected(null)} title={t("appointment")}>
        {selected && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Link href={`/app/patients/${selected.patient_id}`} className="text-xl font-bold hover:text-brand-600">{selected.patient_name}</Link>
                <p className="text-sm text-muted">{selected.patient_mrn}</p>
              </div>
              <AppointmentBadge status={selected.status} />
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-surface-2 p-3"><dt className="flex items-center gap-1 text-xs text-muted"><Clock className="size-3" />{t("date")}</dt><dd className="mt-1 font-semibold">{day(selected.starts_at, locale)} · {time(selected.starts_at, locale)}–{time(selected.ends_at, locale)}</dd></div>
              <div className="rounded-2xl bg-surface-2 p-3"><dt className="flex items-center gap-1 text-xs text-muted"><Stethoscope className="size-3" />{t("doctor")}</dt><dd className="mt-1 font-semibold">{selected.doctor_name}</dd></div>
              <div className="rounded-2xl bg-surface-2 p-3"><dt className="text-xs text-muted">{t("service")}</dt><dd className="mt-1 font-semibold">{selected.service}</dd></div>
              <div className="rounded-2xl bg-surface-2 p-3"><dt className="text-xs text-muted">{t("reason")}</dt><dd className="mt-1 font-semibold">{selected.reason || "—"}</dd></div>
            </dl>
            <div className="flex flex-wrap gap-2">
              {(ACTIONS[selected.status] ?? []).filter((a) => !a.clinician || clinician).map((a) => (
                <Button key={a.to} variant={a.variant ?? "primary"} loading={busy} onClick={() => changeStatus(selected, a.to)}>{t(a.label)}</Button>
              ))}
              {selected.visit_id && <Button href={`/app/visits/${selected.visit_id}`} variant="secondary"><FileText className="size-4" />{t("open_visit")}</Button>}
            </div>
          </div>
        )}
      </Drawer>

      <Drawer open={!!booking} onClose={() => setBooking(null)} title={t("book_title")}>
        {booking && <BookingForm initialDate={booking} onBooked={(a) => { setBooking(null); setData((list) => [...(list ?? []), a]); setSelected(a); }} />}
      </Drawer>
    </div>
  );
}
