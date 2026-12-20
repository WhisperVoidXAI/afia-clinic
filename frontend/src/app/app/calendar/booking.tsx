"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Search } from "lucide-react";
import { Avatar, Button, Input, Label, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useLocale } from "@/lib/providers";
import type { Appointment, PatientPage, PatientRow, Service, User } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { cn, isoDate } from "@/lib/utils";

export function BookingForm({ initialDate, initialPatient, onBooked }: { initialDate: Date; initialPatient?: PatientRow | null; onBooked: (a: Appointment) => void }) {
  const { t } = useLocale();
  const { data: doctors } = useApi<User[]>("/api/doctors");
  const { data: services } = useApi<Service[]>("/api/services");
  const [patient, setPatient] = useState<PatientRow | null>(initialPatient ?? null);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<PatientRow[]>([]);
  const [doctorId, setDoctorId] = useState<number | "">("");
  const [serviceId, setServiceId] = useState<number | "">("");
  const [date, setDate] = useState(isoDate(initialDate));
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (doctors?.length && doctorId === "") setDoctorId(doctors[0].id);
    if (services?.length && serviceId === "") setServiceId(services.find((s) => s.code === "CONS")?.id ?? services[0].id);
  }, [doctors, services, doctorId, serviceId]);

  useEffect(() => {
    if (query.trim().length < 2) { setMatches([]); return; }
    const timer = setTimeout(() => {
      api<PatientPage>(`/api/patients?size=6&q=${encodeURIComponent(query)}`).then((p) => setMatches(p.items)).catch(() => setMatches([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!doctorId || !serviceId || !date) return;
    setSlot(null);
    setSlots(null);
    api<{ slots: string[] }>(`/api/availability?doctor_id=${doctorId}&day=${date}&service_id=${serviceId}`).then((r) => setSlots(r.slots)).catch(() => setSlots([]));
  }, [doctorId, serviceId, date]);

  const friday = new Date(`${date}T12:00:00`).getDay() === 5;

  async function book() {
    if (!patient || !doctorId || !serviceId || !slot) return;
    setSaving(true);
    setError(null);
    try {
      onBooked(await api<Appointment>("/api/appointments", { method: "POST", json: { patient_id: patient.id, doctor_id: doctorId, service_id: serviceId, starts_at: `${date}T${slot}:00`, reason } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <Label>{t("patient")}</Label>
        {patient ? (
          <div className="flex items-center gap-3 rounded-2xl border border-brand-300 bg-brand-50/50 p-3 dark:bg-brand-500/10">
            <Avatar name={patient.name} />
            <div className="flex-1"><p className="font-semibold">{patient.name}</p><p className="text-xs text-muted">{patient.mrn} · {patient.age} {t("years")}</p></div>
            {!initialPatient && <button onClick={() => setPatient(null)} className="text-xs font-semibold text-brand-600">✕</button>}
          </div>
        ) : (
          <div className="relative">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("find_patient")} className="ps-10" />
            {matches.length > 0 && (
              <ul className="absolute inset-x-0 top-12 z-10 overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
                {matches.map((p) => (
                  <li key={p.id}><button onClick={() => { setPatient(p); setQuery(""); }} className="flex w-full items-center gap-3 px-3 py-2.5 text-start hover:bg-surface-2">
                    <Avatar name={p.name} size="sm" /><span className="flex-1 text-sm font-medium">{p.name}</span><span className="text-xs text-muted">{p.mrn}</span>
                  </button></li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><Label>{t("doctor")}</Label><Select className="h-11 w-full" value={doctorId} onChange={(e) => setDoctorId(Number(e.target.value))}>{doctors?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></div>
        <div><Label>{t("service")}</Label><Select className="h-11 w-full" value={serviceId} onChange={(e) => setServiceId(Number(e.target.value))}>{services?.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.duration_min}′</option>)}</Select></div>
      </div>
      <div><Label>{t("date")}</Label><Input type="date" value={date} min={isoDate(new Date())} onChange={(e) => setDate(e.target.value)} /></div>
      <div>
        <Label>{t("available_slots")}</Label>
        {friday ? <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">{t("closed_friday")}</p>
          : slots === null ? <div className="grid grid-cols-4 gap-2">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton h-9 rounded-xl" />)}</div>
          : slots.length === 0 ? <p className="text-sm text-muted">{t("no_slots")}</p>
          : (
            <div className="scrollbar-thin grid max-h-48 grid-cols-4 gap-2 overflow-y-auto">
              {slots.map((s) => (
                <button key={s} onClick={() => setSlot(s)} className={cn("h-9 rounded-xl border text-sm font-medium tabular-nums transition", slot === s ? "border-brand-600 bg-brand-600 text-white" : "border-line hover:border-brand-300")}>{s}</button>
              ))}
            </div>
          )}
      </div>
      <div><Label>{t("reason")}</Label><Input value={reason} onChange={(e) => setReason(e.target.value)} /></div>
      {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
      <Button size="lg" className="w-full" onClick={book} loading={saving} disabled={!patient || !slot}><CheckCircle2 className="size-4" />{t("book")}</Button>
    </div>
  );
}
