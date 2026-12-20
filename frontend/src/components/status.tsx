"use client";

import { useLocale } from "@/lib/providers";
import type { AppointmentStatus, InvoiceStatus } from "@/lib/types";
import { Badge, type Tone } from "./ui";

const apptTone: Record<AppointmentStatus, Tone> = {
  scheduled: "gray", checked_in: "amber", in_progress: "brand", completed: "green", cancelled: "red", no_show: "red",
};
export function AppointmentBadge({ status }: { status: AppointmentStatus }) {
  const { t } = useLocale();
  return <Badge tone={apptTone[status]}>{t(`status_${status}`)}</Badge>;
}

const invTone: Record<InvoiceStatus, Tone> = { paid: "green", unpaid: "amber", overdue: "red", void: "gray" };
export function InvoiceBadge({ status }: { status: InvoiceStatus }) {
  const { t } = useLocale();
  return <Badge tone={invTone[status]}>{t(status)}</Badge>;
}

export function Drawer({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm" onClick={onClose} />
      <div className={`absolute inset-y-0 end-0 flex w-full animate-fade-up flex-col bg-surface shadow-2xl ${wide ? "max-w-2xl" : "max-w-md"}`}>
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-xl text-muted hover:bg-surface-2" aria-label="Close">✕</button>
        </div>
        <div className="scrollbar-thin flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}
