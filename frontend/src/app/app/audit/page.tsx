"use client";

import Link from "next/link";
import { ScrollText } from "lucide-react";
import { Avatar, Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton, type Tone } from "@/components/ui";
import { useLocale } from "@/lib/providers";
import { useApi } from "@/lib/use-api";
import { day, time } from "@/lib/utils";

interface Event { user: string; action: string; entity: string; entity_id: number; at: string }
const tone: Record<string, Tone> = { view: "gray", create: "brand", book: "brand", reschedule: "amber", update: "amber", sign: "green", payment: "green", void: "red", ai_assist: "brand" };

const LABELS = {
  en: {
    view: "Viewed", create: "Created", book: "Booked", reschedule: "Rescheduled", update: "Updated", sign: "Signed",
    payment: "Payment", void: "Voided", ai_assist: "AI assist", status: "Status",
    patient: "Patient", visit: "Visit", invoice: "Invoice", appointment: "Appointment",
  },
  ar: {
    view: "عرض", create: "إنشاء", book: "حجز", reschedule: "إعادة جدولة", update: "تعديل", sign: "توقيع",
    payment: "دفع", void: "إلغاء", ai_assist: "المساعد الذكي", status: "تغيير الحالة",
    patient: "مريض", visit: "زيارة", invoice: "فاتورة", appointment: "موعد",
  },
} as const;

export default function AuditPage() {
  const { t, locale } = useLocale();
  const L: Record<string, string> = LABELS[locale];
  const actionLabel = (a: string) => {
    const [kind, status] = a.split(":");
    return status ? `${L.status} · ${t(`status_${status}` as Parameters<typeof t>[0])}` : L[kind] ?? kind;
  };
  const { data, error, loading, reload } = useApi<Event[]>("/api/audit?limit=200");
  return (
    <div>
      <PageHeader title={t("audit_title")} subtitle={t("audit_sub")} />
      {error && <ErrorState title={t("error_title")} message={error} onRetry={reload} retry={t("retry")} />}
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-surface-2/60 text-xs uppercase tracking-wider text-muted">
            <tr>{(["when", "who", "action", "record"] as const).map((c) => <th key={c} className="px-4 py-3 text-start font-medium">{t(c)}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {loading && Array.from({ length: 8 }, (_, i) => <tr key={i}><td colSpan={4} className="p-3"><Skeleton className="h-8" /></td></tr>)}
            {data?.map((e, i) => (
              <tr key={i}>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted">{day(e.at, locale)} · {time(e.at, locale)}</td>
                <td className="px-4 py-3"><span className="flex items-center gap-2"><Avatar name={e.user} size="sm" />{e.user}</span></td>
                <td className="px-4 py-3"><Badge tone={tone[e.action.split(":")[0]] ?? "gray"}>{actionLabel(e.action)}</Badge></td>
                <td className="px-4 py-3">{e.entity === "patient" ? <Link href={`/app/patients/${e.entity_id}`} className="font-medium text-brand-600 hover:underline">{L.patient} #{e.entity_id}</Link> : `${L[e.entity] ?? e.entity} #${e.entity_id}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.length === 0 && <div className="p-6"><EmptyState icon={<ScrollText className="size-5" />} title="—" /></div>}
      </Card>
    </div>
  );
}
