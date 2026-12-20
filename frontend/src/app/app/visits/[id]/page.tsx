"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { AlertOctagon, AlertTriangle, Bot, Check, ClipboardCheck, HeartPulse, Lock, Pill, Plus, Search, Sparkles, Stethoscope, Trash2, X } from "lucide-react";
import { Avatar, Badge, Button, Card, CardHeader, ErrorState, Input, Label, Skeleton, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth, useLocale } from "@/lib/providers";
import type { AssistResult, Diagnosis, Interaction, PatientProfile, Prescription, Visit, Vitals } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { cn, day, time } from "@/lib/utils";

const VITALS: { key: keyof Vitals; label: "bp" | "hr" | "temp" | "spo2" | "rr" | "weight" | "height" | "glucose"; unit: string }[] = [
  { key: "bp_systolic", label: "bp", unit: "SYS" }, { key: "bp_diastolic", label: "bp", unit: "DIA" }, { key: "heart_rate", label: "hr", unit: "bpm" },
  { key: "temperature", label: "temp", unit: "°C" }, { key: "spo2", label: "spo2", unit: "%" }, { key: "respiratory_rate", label: "rr", unit: "/min" },
  { key: "weight", label: "weight", unit: "kg" }, { key: "height", label: "height", unit: "cm" }, { key: "glucose", label: "glucose", unit: "mg/dL" },
];
const severityStyle = {
  major: "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200",
  allergy: "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200",
  moderate: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200",
} as const;
const flagStyle: Record<string, string> = { critical: "text-rose-600", warning: "text-amber-600", info: "text-sky-600" };

function InteractionList({ items }: { items: Interaction[] }) {
  const { t } = useLocale();
  return (
    <ul className="space-y-2">
      {items.map((i, n) => (
        <li key={n} className={cn("rounded-xl border p-3 text-sm", severityStyle[i.severity])}>
          <p className="flex items-center gap-1.5 font-semibold">{i.severity === "moderate" ? <AlertTriangle className="size-4" /> : <AlertOctagon className="size-4" />}{t(`severity_${i.severity}`)} · {i.drugs.join(" + ")}</p>
          <p className="mt-1 leading-relaxed opacity-90">{i.message}</p>
        </li>
      ))}
    </ul>
  );
}

export default function VisitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t, locale } = useLocale();
  const { user } = useAuth();
  const { data: visit, error, loading, reload, setData } = useApi<Visit>(`/api/visits/${id}`);
  const { data: patient } = useApi<PatientProfile>(visit ? `/api/patients/${visit.patient_id}` : null);
  const { data: drugs } = useApi<string[]>("/api/drugs");
  const [form, setForm] = useState<Visit | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "signing">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const [icdQuery, setIcdQuery] = useState("");
  const [icd, setIcd] = useState<Diagnosis[]>([]);
  const [live, setLive] = useState<Interaction[]>([]);
  const [assist, setAssist] = useState<AssistResult | null>(null);
  const [assisting, setAssisting] = useState(false);

  useEffect(() => {
    if (visit) setForm(structuredClone(visit));
  }, [visit]);

  useEffect(() => {
    if (icdQuery.trim().length < 3) { setIcd([]); return; }
    const timer = setTimeout(() => api<Diagnosis[]>(`/api/ai/icd?q=${encodeURIComponent(icdQuery)}`).then(setIcd).catch(() => setIcd([])), 250);
    return () => clearTimeout(timer);
  }, [icdQuery]);

  const rxKey = form?.prescriptions.map((r) => r.drug.trim().toLowerCase()).filter(Boolean).join("|") ?? "";
  useEffect(() => {
    if (!patient || !rxKey) { setLive([]); return; }
    const all = [...new Set([...rxKey.split("|"), ...patient.medications.map((m) => m.toLowerCase())])];
    api<{ interactions: Interaction[] }>("/api/ai/interactions", { method: "POST", json: { drugs: all, allergies: patient.allergies } })
      .then((r) => setLive(r.interactions)).catch(() => setLive([]));
  }, [rxKey, patient]);

  if (error) return <ErrorState title={t("error_title")} message={error} onRetry={reload} retry={t("retry")} />;
  if (loading || !form || !visit) return <div className="grid gap-6 xl:grid-cols-3"><Skeleton className="h-[720px] xl:col-span-2" /><Skeleton className="h-[520px]" /></div>;

  const locked = !!visit.signed_at || !(user?.role === "doctor" || user?.role === "admin");
  const set = <K extends keyof Visit>(k: K, value: Visit[K]) => setForm({ ...form, [k]: value });
  const setVital = (k: keyof Vitals, value: string) => set("vitals", { ...form.vitals, [k]: value === "" ? null : Number(value) });
  const setRx = (i: number, patch: Partial<Prescription>) => set("prescriptions", form.prescriptions.map((r, n) => (n === i ? { ...r, ...patch } : r)));

  async function save(): Promise<boolean> {
    if (!form) return false;
    setState("saving"); setProblem(null);
    try {
      const body = {
        chief_complaint: form.chief_complaint, subjective: form.subjective, objective: form.objective, assessment: form.assessment, plan: form.plan,
        vitals: form.vitals, diagnoses: form.diagnoses, follow_up_days: form.follow_up_days || null,
        prescriptions: form.prescriptions.filter((r) => r.drug.trim()).map(({ drug, dose, frequency, duration_days, instructions }) => ({ drug, dose, frequency, duration_days, instructions })),
      };
      setData(await api<Visit>(`/api/visits/${id}`, { method: "PUT", json: body }));
      setState("saved");
      setTimeout(() => setState("idle"), 1500);
      return true;
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Error");
      setState("idle");
      return false;
    }
  }

  async function sign() {
    if (!(await save())) return;
    setState("signing");
    try {
      setData(await api<Visit>(`/api/visits/${id}/sign`, { method: "POST" }));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Error");
    } finally {
      setState("idle");
    }
  }

  async function analyse() {
    setAssisting(true);
    try {
      if (!locked) await save();
      setAssist(await api<AssistResult>("/api/ai/visit-assist", { method: "POST", json: { visit_id: Number(id) } }));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Error");
    } finally {
      setAssisting(false);
    }
  }

  const addDiagnosis = (d: Diagnosis) => {
    if (!form.diagnoses.some((x) => x.code === d.code)) set("diagnoses", [...form.diagnoses, d]);
    setIcdQuery(""); setIcd([]);
  };

  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-center gap-4 p-5">
        <Avatar name={visit.patient_name} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-wider text-muted">{t("visit_title")} · {day(visit.started_at, locale)} {time(visit.started_at, locale)}</p>
          <Link href={`/app/patients/${visit.patient_id}`} className="text-xl font-bold hover:text-brand-600">{visit.patient_name}</Link>
          <p className="flex items-center gap-1.5 text-sm text-muted"><Stethoscope className="size-3.5" />{visit.doctor_name}{patient && ` · ${patient.age} ${t("years")} · ${patient.gender === "Female" ? t("female") : t("male")}`}</p>
        </div>
        {patient && patient.allergies.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-rose-50 px-3 py-2 dark:bg-rose-500/10">
            <AlertTriangle className="size-4 text-rose-600" />{patient.allergies.map((a) => <Badge key={a} tone="red">{a}</Badge>)}
          </div>
        )}
        <Badge tone={visit.signed_at ? "green" : "amber"} className="text-sm">{visit.signed_at ? <><Lock className="size-3" />{t("signed")}</> : t("draft")}</Badge>
      </Card>

      {visit.signed_at && <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200"><Lock className="size-4" />{t("locked")} {day(visit.signed_at, locale)} {time(visit.signed_at, locale)}</p>}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title={t("vitals")} icon={<HeartPulse className="size-5" />} />
            <div className="grid grid-cols-3 gap-3 p-5 sm:grid-cols-5 sm:p-6">
              {VITALS.map((f) => (
                <label key={f.key} className="block">
                  <span className="mb-1 block text-xs text-muted">{t(f.label)} <span className="opacity-70">{f.unit}</span></span>
                  <Input type="number" step="any" disabled={locked} value={form.vitals[f.key] ?? ""} onChange={(e) => setVital(f.key, e.target.value)} className="h-10 tabular-nums" />
                </label>
              ))}
            </div>
          </Card>

          <Card className="space-y-4 p-5 sm:p-6">
            <div><Label>{t("chief_complaint")}</Label><Input disabled={locked} value={form.chief_complaint} onChange={(e) => set("chief_complaint", e.target.value)} /></div>
            <div className="grid gap-4 md:grid-cols-2">
              {(["subjective", "objective", "assessment", "plan"] as const).map((k) => (
                <div key={k}><Label>{t(k)}</Label><Textarea dir="auto" rows={4} disabled={locked} value={form[k]} onChange={(e) => set(k, e.target.value)} /></div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title={t("diagnoses")} subtitle="ICD-10" icon={<ClipboardCheck className="size-5" />} />
            <div className="space-y-3 p-5 sm:p-6">
              <div className="flex flex-wrap gap-2">
                {form.diagnoses.map((d) => (
                  <span key={d.code} className="flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-sm dark:border-brand-500/30 dark:bg-brand-500/10">
                    <b className="text-brand-700 dark:text-brand-200">{d.code}</b>{d.label}
                    {!locked && <button onClick={() => set("diagnoses", form.diagnoses.filter((x) => x.code !== d.code))} aria-label={t("cancel")}><X className="size-3.5 text-muted hover:text-rose-600" /></button>}
                  </span>
                ))}
              </div>
              {!locked && (
                <div className="relative">
                  <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <Input value={icdQuery} onChange={(e) => setIcdQuery(e.target.value)} placeholder={t("add_diagnosis")} className="ps-10" />
                  {icd.length > 0 && (
                    <ul className="absolute inset-x-0 top-12 z-10 overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
                      {icd.map((d) => <li key={d.code}><button onClick={() => addDiagnosis(d)} className="flex w-full gap-3 px-3 py-2.5 text-start text-sm hover:bg-surface-2"><b className="w-16 text-brand-600">{d.code}</b>{d.label}</button></li>)}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title={t("prescriptions")} icon={<Pill className="size-5" />} action={!locked && <Button size="sm" variant="secondary" onClick={() => set("prescriptions", [...form.prescriptions, { drug: "", dose: "", frequency: "", duration_days: 7, instructions: "" }])}><Plus className="size-4" />{t("add_drug")}</Button>} />
            <div className="space-y-3 p-5 sm:p-6">
              <datalist id="drug-list">{drugs?.map((d) => <option key={d} value={d} />)}</datalist>
              {form.prescriptions.map((r, i) => (
                <div key={i} className="grid grid-cols-2 gap-2 rounded-2xl border border-line p-3 sm:grid-cols-[2fr_1fr_1.4fr_0.7fr_auto]">
                  <Input list="drug-list" disabled={locked} placeholder={t("drug")} value={r.drug} onChange={(e) => setRx(i, { drug: e.target.value })} className="h-10" />
                  <Input disabled={locked} placeholder={t("dose")} value={r.dose} onChange={(e) => setRx(i, { dose: e.target.value })} className="h-10" />
                  <Input disabled={locked} placeholder={t("frequency")} value={r.frequency} onChange={(e) => setRx(i, { frequency: e.target.value })} className="h-10" />
                  <Input disabled={locked} type="number" min={1} title={t("days")} value={r.duration_days} onChange={(e) => setRx(i, { duration_days: Number(e.target.value) || 1 })} className="h-10" />
                  {!locked && <button onClick={() => set("prescriptions", form.prescriptions.filter((_, n) => n !== i))} className="grid size-10 place-items-center rounded-xl text-muted hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10" aria-label={t("cancel")}><Trash2 className="size-4" /></button>}
                </div>
              ))}
              {live.length > 0 && <InteractionList items={live} />}
            </div>
          </Card>

          {!locked && (
            <Card className="flex flex-wrap items-center gap-3 p-5">
              <label className="flex items-center gap-2 text-sm">{t("follow_up")}<Input type="number" min={1} value={form.follow_up_days ?? ""} onChange={(e) => set("follow_up_days", e.target.value ? Number(e.target.value) : null)} className="h-10 w-24" /></label>
              {problem && <p className="text-sm text-rose-600">{problem}</p>}
              <div className="ms-auto flex gap-2">
                <Button variant="secondary" onClick={save} loading={state === "saving"}>{state === "saved" ? <><Check className="size-4 text-emerald-500" />{t("saved")}</> : t("save_draft")}</Button>
                <Button onClick={sign} loading={state === "signing"} disabled={!form.assessment.trim() || !form.plan.trim()} title={t("sign_hint")}><Lock className="size-4" />{t("sign_visit")}</Button>
              </div>
            </Card>
          )}
        </div>

        <Card className="h-fit overflow-hidden xl:sticky xl:top-24">
          <div className="bg-gradient-to-br from-brand-600 to-cyan-700 p-5 text-white">
            <p className="flex items-center gap-2 font-semibold"><Sparkles className="size-5 text-brand-200" />{t("ai_assistant")}</p>
            <p className="mt-1 text-sm leading-relaxed text-white/80">{t("ai_intro")}</p>
            <Button variant="secondary" className="mt-4 w-full border-0" onClick={analyse} loading={assisting}><Bot className="size-4" />{assisting ? t("ai_running") : t("ai_run")}</Button>
          </div>
          {assist && (
            <div className="scrollbar-thin max-h-[70vh] space-y-5 overflow-y-auto p-5">
              <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{t("vital_flags")}</h3>
                {assist.vital_flags.length === 0 ? <p className="text-sm text-muted">{t("no_issues")}</p> : (
                  <ul className="space-y-1.5">{assist.vital_flags.map((f) => <li key={f.key} className={cn("flex items-start gap-2 text-sm", flagStyle[f.level])}><HeartPulse className="mt-0.5 size-4 shrink-0" /><span>{f.message}</span></li>)}</ul>
                )}
              </section>
              <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{t("interactions")}</h3>
                {assist.interactions.length === 0 ? <p className="text-sm text-muted">{t("no_issues")}</p> : <InteractionList items={assist.interactions} />}
              </section>
              <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{t("clinician_summary")}</h3><p className="rounded-xl bg-surface-2 p-3 text-sm leading-relaxed">{assist.clinician_summary}</p></section>
              <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{t("patient_summary")}</h3><p className="rounded-xl bg-brand-50 p-3 text-sm leading-relaxed dark:bg-brand-500/10">{assist.patient_summary}</p></section>
              {assist.follow_ups.length > 0 && (
                <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{t("follow_ups")}</h3>
                  <ul className="space-y-1.5">{assist.follow_ups.map((f) => <li key={f} className="flex items-start gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-brand-500" />{f}</li>)}</ul>
                </section>
              )}
              {assist.icd_suggestions.length > 0 && (
                <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{t("icd_suggestions")}</h3>
                  <ul className="space-y-1.5">{assist.icd_suggestions.map((d) => (
                    <li key={d.code} className="flex items-center gap-2 text-sm"><b className="w-14 text-brand-600">{d.code}</b><span className="flex-1">{d.label}</span>
                      {!locked && !form.diagnoses.some((x) => x.code === d.code) && <Button size="sm" variant="ghost" onClick={() => addDiagnosis(d)}><Plus className="size-3.5" />{t("add")}</Button>}</li>
                  ))}</ul>
                </section>
              )}
              <p className="border-t border-line pt-3 text-[11px] leading-relaxed text-muted">{assist.disclaimer} · {t("engine")}: {assist.engine}</p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
