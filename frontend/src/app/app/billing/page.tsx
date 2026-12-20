"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, Banknote, CheckCircle2, CreditCard, Landmark, Receipt, Search, ShieldCheck, Wallet, XCircle } from "lucide-react";
import { Drawer, InvoiceBadge } from "@/components/status";
import { Button, Card, EmptyState, ErrorState, Input, PageHeader, Skeleton, StatCard } from "@/components/ui";
import { api } from "@/lib/api";
import { useLocale } from "@/lib/providers";
import type { Invoice, InvoiceList, InvoiceStatus } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { cn, day, money } from "@/lib/utils";

const METHODS = [["cash", Banknote], ["card", CreditCard], ["insurance", ShieldCheck], ["transfer", Landmark]] as const;

export default function BillingPage() {
  const { t, locale } = useLocale();
  const [status, setStatus] = useState<InvoiceStatus | "">("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [method, setMethod] = useState<(typeof METHODS)[number][0]>("card");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(q), 300);
    return () => clearTimeout(timer);
  }, [q]);
  const qs = new URLSearchParams();
  if (status) qs.set("status", status);
  if (search) qs.set("q", search);
  const { data, error, loading, reload } = useApi<InvoiceList>(`/api/invoices?${qs}`);
  const cur = (n: number) => money(n, locale);

  async function act(path: "pay" | "void") {
    if (!selected) return;
    setBusy(true);
    try {
      setSelected(await api<Invoice>(`/api/invoices/${selected.id}/${path}`, { method: "POST", json: path === "pay" ? { method } : undefined }));
      reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("billing_title")} subtitle={t("billing_sub")} />
      {data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label={t("paid")} value={cur(data.summary.paid)} icon={<CheckCircle2 className="size-5" />} tone="green" />
          <StatCard label={t("outstanding")} value={cur(data.summary.outstanding)} icon={<Wallet className="size-5" />} tone="amber" />
          <StatCard label={t("overdue")} value={cur(data.summary.overdue)} icon={<AlertCircle className="size-5" />} tone="rose" />
          <StatCard label={t("invoices")} value={data.summary.count} icon={<Receipt className="size-5" />} />
        </div>
      ) : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-36" />)}</div>}

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="flex rounded-xl border border-line p-1">
            {(["", "unpaid", "overdue", "paid", "void"] as const).map((s) => (
              <button key={s || "all"} onClick={() => setStatus(s)} className={cn("rounded-lg px-3 py-1.5 text-sm font-medium transition", status === s ? "bg-brand-600 text-white" : "text-muted hover:text-ink")}>{s ? t(s) : t("all")}</button>
            ))}
          </div>
          <div className="relative ms-auto min-w-64">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search_invoices")} className="h-10 ps-10" />
          </div>
        </div>
        {error && <div className="p-4"><ErrorState title={t("error_title")} message={error} onRetry={reload} retry={t("retry")} /></div>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-surface-2/60 text-xs uppercase tracking-wider text-muted">
              <tr>{(["invoice", "patient", "issued", "due", "total", "col_status"] as const).map((c) => <th key={c} className="px-4 py-3 text-start font-medium">{t(c)}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading && Array.from({ length: 6 }, (_, i) => <tr key={i}><td colSpan={6} className="p-3"><Skeleton className="h-9" /></td></tr>)}
              {!loading && data?.items.map((i) => (
                <tr key={i.id} onClick={() => setSelected(i)} className="cursor-pointer transition hover:bg-surface-2/60">
                  <td className="px-4 py-3 font-semibold">{i.number}</td>
                  <td className="px-4 py-3">{i.patient_name}</td>
                  <td className="px-4 py-3 text-muted">{day(i.issued_at, locale)}</td>
                  <td className={cn("px-4 py-3", i.status === "overdue" ? "font-medium text-rose-600" : "text-muted")}>{day(i.due_at, locale)}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{cur(i.total)}</td>
                  <td className="px-4 py-3"><InvoiceBadge status={i.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && data?.items.length === 0 && <div className="p-6"><EmptyState icon={<Receipt className="size-5" />} title={t("no_invoices")} /></div>}
      </Card>

      <Drawer open={!!selected} onClose={() => setSelected(null)} title={selected ? `${t("invoice")} ${selected.number}` : ""}>
        {selected && (
          <div className="space-y-5">
            <div className="flex items-start justify-between">
              <div><Link href={`/app/patients/${selected.patient_id}`} className="text-lg font-bold hover:text-brand-600">{selected.patient_name}</Link>
                <p className="text-sm text-muted">{t("issued")} {day(selected.issued_at, locale)} · {t("due")} {day(selected.due_at, locale)}</p></div>
              <InvoiceBadge status={selected.status} />
            </div>
            <table className="w-full text-sm">
              <thead className="text-xs text-muted"><tr><th className="py-2 text-start font-medium">{t("description")}</th><th className="py-2 text-end font-medium">{t("qty")}</th><th className="py-2 text-end font-medium">{t("price")}</th></tr></thead>
              <tbody className="divide-y divide-line">{selected.items.map((it, n) => <tr key={n}><td className="py-2.5">{it.description}</td><td className="py-2.5 text-end tabular-nums">{it.quantity}</td><td className="py-2.5 text-end tabular-nums">{cur(it.unit_price * it.quantity)}</td></tr>)}</tbody>
            </table>
            <dl className="space-y-1.5 rounded-2xl bg-surface-2 p-4 text-sm">
              <div className="flex justify-between"><dt className="text-muted">{t("subtotal")}</dt><dd className="tabular-nums">{cur(selected.subtotal)}</dd></div>
              {selected.discount > 0 && <div className="flex justify-between"><dt className="text-muted">{t("discount")}</dt><dd className="tabular-nums">−{cur(selected.discount)}</dd></div>}
              {selected.tax_rate > 0 && <div className="flex justify-between"><dt className="text-muted">{t("tax")}</dt><dd className="tabular-nums">{selected.tax_rate}%</dd></div>}
              <div className="flex justify-between border-t border-line pt-2 text-base font-bold"><dt>{t("total")}</dt><dd className="tabular-nums">{cur(selected.total)}</dd></div>
            </dl>
            {selected.status === "paid" && selected.paid_at && <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="size-4" />{t("paid_on")} {day(selected.paid_at, locale)} · {selected.payment_method && t((selected.payment_method === "insurance" ? "insurance_m" : selected.payment_method) as "cash")}</p>}
            {(selected.status === "unpaid" || selected.status === "overdue") && (
              <div className="space-y-3">
                <p className="text-sm font-medium">{t("method")}</p>
                <div className="grid grid-cols-4 gap-2">
                  {METHODS.map(([m, Icon]) => (
                    <button key={m} onClick={() => setMethod(m)} className={cn("flex flex-col items-center gap-1 rounded-2xl border p-3 text-xs font-medium transition", method === m ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-200" : "border-line text-muted")}>
                      <Icon className="size-5" />{t(m === "insurance" ? "insurance_m" : m)}
                    </button>
                  ))}
                </div>
                <Button size="lg" className="w-full" loading={busy} onClick={() => act("pay")}><CheckCircle2 className="size-4" />{t("record_payment")} · {cur(selected.total)}</Button>
                <Button variant="ghost" className="w-full text-rose-600" loading={busy} onClick={() => act("void")}><XCircle className="size-4" />{t("void_invoice")}</Button>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
