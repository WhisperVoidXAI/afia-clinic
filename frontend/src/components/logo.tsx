import { cn } from "@/lib/utils";

export function Logo({ className, label }: { className?: string; label?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-bold tracking-tight", className)}>
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-cyan-600 text-white shadow-glow">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden>
          <path d="M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z" fill="currentColor" opacity=".95" />
          <path d="M6.5 12.2h3l1.2-2.4 1.7 4.6 1.2-2.2h3.9" stroke="#0f766e" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      {label && <span className="text-lg">{label}</span>}
    </span>
  );
}
