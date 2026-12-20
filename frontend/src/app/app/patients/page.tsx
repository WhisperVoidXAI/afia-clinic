"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Search, UserPlus, UsersRound } from "lucide-react";
import { Drawer } from "@/components/status";
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Input, Label, PageHeader, Select, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { useLocale } from "@/lib/providers";
import type { PatientPage, PatientProfile } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { cn, day } from "@/lib/utils";

const statusTone = { active: "green", new: "brand", inactive: "gray" } as const;
const list = (v: string) => v.split(",").map((x) => x.trim()).filter(Boolean);

function NewPatient({ onCreated }: { onCreated: (p: PatientProfile) => void }) {
  const { t } = useLocale();
  const [f, setF] = useState({ first_name: "", last_name: "", gender: "Female", date_of_birth: "", phone: "", email: "", blood_type: "", insurance: "", allergies: "", conditions: "", medications: "" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true); setError(null);
    try {
      onCreated(await api<PatientProfile>("/api/patients", { method: "POST", json: {
        ...f, email: f.email || null, blood_type: f.blood_type || null, insurance: f.insurance || null,
        allergies: list(f.allergies), conditions: list(f.conditions), medications: list(f.medications),
      } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div><Label>{t("first_name")}</Label><Input required value={f.first_name} onChange={set("first_name")} /></div>
        <div><Label>{t("last_name")}</Label><Input required value={f.last_name} onChange={set("last_name")} /></div>
        <div><Label>{t("gender")}</Label><Select className="h-11 w-full" value={f.gender} onChange={set("gender")}><option value="Female">{t("female")}</option><option value="Male">{t("male")}</option></Select></div>
        <div><Label>{t("dob")}</Label><Input required type="date" value={f.date_of_birth} onChange={set("date_of_birth")} /></div>
        <div><Label>{t("phone")}</Label><Input required value={f.phone} onChange={set("phone")} placeholder="+962 7…" /></div>
        <div><Label>{t("blood_type")}</Label><Select className="h-11 w-full" value={f.blood_type} onChange={set("blood_type")}><option value="">—</option>{["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((b) => <option key={b}>{b}</option>)}</Select></div>
      </div>
      <div><Label>{t("email")}</Label><Input type="email" value={f.email} onChange={set("email")} /></div>
      <div><Label>{t("insurance")}</Label><Input value={f.insurance} onChange={set("insurance")} /></div>
      {(["allergies", "conditions", "medications"] as const).map((k) => (
        <div key={k}><Label>{t(k)} <span className="font-normal text-muted">· {t("comma_hint")}</span></Label><Input value={f[k]} onChange={set(k)} /></div>
      ))}
      {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
      <Button type="submit" size="lg" className="w-full" loading={saving}><UserPlus className="size-4" />{t("create_patient")}</Button>
    </form>
  );
}

function Patients() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [search, setSearch] = useState(q);
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => { setSearch(q); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [q]);
  const size = 12;
  const qs = new URLSearchParams({ page: String(page), size: String(size), sort });
  if (search) qs.set("q", search);
  if (status) qs.set("status", status);
  const { data, error, loading, reload } = useApi<PatientPage>(`/api/patients?${qs}`);
  const pages = data ? Math.max(1, Math.ceil(data.total / size)) : 1;

  return (
    <div>
      <PageHeader title={t("patients_title")} subtitle={t("patients_sub")} action={<Button onClick={() => setCreating(true)}><UserPlus className="size-4" />{t("new_patient")}</Button>} />
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="relative min-w-64 flex-1">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search_placeholder")} className="h-10 ps-10" />
          </div>
          <div className="flex rounded-xl border border-line p-1">
            {(["", "active", "new", "inactive"] as const).map((s) => (
              <button key={s || "all"} onClick={() => { setStatus(s); setPage(1); }} className={cn("rounded-lg px-3 py-1.5 text-sm font-medium transition", status === s ? "bg-brand-600 text-white" : "text-muted hover:text-ink")}>
                {s ? t(`status_${s}`) : t("all")}
              </button>
            ))}
          </div>
          <Select value={sort} onChange={(e) => setSort(e.target.value)}><option value="recent">{t("sort_recent")}</option><option value="name">{t("sort_name")}</option><option value="age">{t("sort_age")}</option></Select>
        </div>
        {error && <div className="p-4"><ErrorState title={t("error_title")} message={error} onRetry={reload} retry={t("retry")} /></div>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead className="bg-surface-2/60 text-xs uppercase tracking-wider text-muted">
              <tr>{(["col_patient", "col_age", "col_phone", "col_conditions", "col_last", "col_next", "col_status"] as const).map((c) => <th key={c} className="whitespace-nowrap px-4 py-3 text-start font-medium">{t(c)}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading && Array.from({ length: 6 }, (_, i) => <tr key={i}><td colSpan={7} className="p-3"><Skeleton className="h-10" /></td></tr>)}
              {!loading && data?.items.map((p) => (
                <tr key={p.id} onClick={() => router.push(`/app/patients/${p.id}`)} className="cursor-pointer transition hover:bg-surface-2/60">
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={p.name} />
                      <div>
                        <Link href={`/app/patients/${p.id}`} className="flex items-center gap-1.5 font-semibold hover:text-brand-600">{p.name}{p.allergies.length > 0 && <AlertTriangle className="size-3.5 text-rose-500" aria-label={t("allergies")} />}</Link>
                        <p className="text-xs text-muted">{p.mrn} · {p.gender === "Female" ? t("female") : t("male")}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{p.age}</td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted"><bdi dir="ltr">{p.phone}</bdi></td>
                  <td className="px-4 py-3"><div className="flex max-w-64 flex-wrap gap-1">{p.conditions.slice(0, 2).map((c) => <Badge key={c}>{c}</Badge>)}{p.conditions.length > 2 && <Badge>+{p.conditions.length - 2}</Badge>}</div></td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted">{p.last_visit ? day(p.last_visit, locale) : "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3">{p.next_appointment ? <span className="font-medium">{day(p.next_appointment, locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span> : <span className="text-muted">—</span>}</td>
                  <td className="px-4 py-3"><Badge tone={statusTone[p.status]}>{t(`status_${p.status}`)}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && data?.items.length === 0 && <div className="p-6"><EmptyState icon={<UsersRound className="size-5" />} title={t("no_patients")} /></div>}
        {data && data.total > 0 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm text-muted">
            <span>{t("showing")} {(page - 1) * size + 1}–{Math.min(page * size, data.total)} {t("of")} {data.total}</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="size-4 rtl:rotate-180" />{t("prev")}</Button>
              <span className="tabular-nums">{page} / {pages}</span>
              <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t("next")}<ChevronRight className="size-4 rtl:rotate-180" /></Button>
            </div>
          </div>
        )}
      </Card>
      <Drawer open={creating} onClose={() => setCreating(false)} title={t("new_patient")}>
        <NewPatient onCreated={(p) => router.push(`/app/patients/${p.id}`)} />
      </Drawer>
    </div>
  );
}

export default function PatientsPage() {
  return <Suspense><Patients /></Suspense>;
}
