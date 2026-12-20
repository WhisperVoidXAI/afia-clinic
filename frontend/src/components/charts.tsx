"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useTheme } from "@/lib/providers";

function useColors() {
  const { dark } = useTheme();
  return { grid: dark ? "#1d3a3f" : "#e5eeee", text: dark ? "#8fb3af" : "#64748b", bg: dark ? "#0d1c1f" : "#ffffff", border: dark ? "#1d3a3f" : "#e2ebeb" };
}
const tip = (c: ReturnType<typeof useColors>) => ({
  contentStyle: { background: c.bg, border: `1px solid ${c.border}`, borderRadius: 14, boxShadow: "0 10px 30px -12px rgb(0 0 0 / .25)", fontSize: 12 },
  cursor: { fill: "rgb(13 148 136 / .06)" },
});

export const PALETTE = ["#0d9488", "#0891b2", "#6366f1", "#f59e0b", "#ec4899", "#84cc16", "#8b5cf6"];

export function AreaTrend({ data }: { data: { label: string; value: number }[] }) {
  const c = useColors();
  return (
    <ResponsiveContainer width="100%" height={250}>
      <AreaChart data={data} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
        <defs><linearGradient id="trend" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0d9488" stopOpacity={0.35} /><stop offset="100%" stopColor="#0d9488" stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: c.text, fontSize: 11 }} interval="preserveStartEnd" />
        <YAxis tickLine={false} axisLine={false} tick={{ fill: c.text, fontSize: 12 }} allowDecimals={false} />
        <Tooltip {...tip(c)} />
        <Area type="monotone" dataKey="value" stroke="#0d9488" strokeWidth={2.5} fill="url(#trend)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, format }: { data: { name: string; value: number }[]; format: (v: number) => string }) {
  const c = useColors();
  return (
    <ResponsiveContainer width="100%" height={250}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={95} paddingAngle={3} stroke="none">
          {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
        </Pie>
        <Tooltip {...tip(c)} formatter={(v) => format(Number(v))} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function VitalsLines({ data, series }: { data: Record<string, string | number | null>[]; series: { key: string; name: string; color: string }[] }) {
  const c = useColors();
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: c.text, fontSize: 11 }} />
        <YAxis tickLine={false} axisLine={false} tick={{ fill: c.text, fontSize: 12 }} domain={["auto", "auto"]} />
        <Tooltip {...tip(c)} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12, color: c.text }} />
        {series.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2.5} dot={{ r: 3 }} connectNulls />)}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function Bars({ data, color = "#0d9488" }: { data: { label: string; value: number }[]; color?: string }) {
  const c = useColors();
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 10, right: 6, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: c.text, fontSize: 11 }} />
        <YAxis tickLine={false} axisLine={false} tick={{ fill: c.text, fontSize: 12 }} />
        <Tooltip {...tip(c)} />
        <Bar dataKey="value" fill={color} radius={[8, 8, 0, 0]} maxBarSize={40} />
      </BarChart>
    </ResponsiveContainer>
  );
}
