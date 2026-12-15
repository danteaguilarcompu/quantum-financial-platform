import { useEffect, useMemo, useRef } from "react";
import { createChart } from "lightweight-charts";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, AreaChart, Area, BarChart, Bar,
} from "recharts";
import { cssVar, usePrefs } from "../prefs";

function useThemeColors() {
  const prefs = usePrefs(); // re-render al cambiar tema/acento
  return useMemo(() => {
    const g = (n: string, fb: string) => cssVar(n) || fb;
    return {
      grid: g("--q-grid", "#16223a"), mut: g("--q-mut", "#8b9bb4"),
      accent: g("--q-accent", "#6d8dff"), accent2: g("--q-accent2", "#a78bfa"),
      up: g("--q-up", "#22c55e"), down: g("--q-down", "#ef4444"),
      panel: g("--q-panel", "#0b1220"), line: g("--q-line", "#1c2942"), text: g("--q-text", "#e6edf7"),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.themeId, prefs.customAccent]);
}

export function CandleChart({ candles, height = 380 }: { candles: any[]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const c = useThemeColors();
  useEffect(() => {
    if (!ref.current || !candles?.length) return;
    const chart = createChart(ref.current, {
      height, layout: { background: { color: "transparent" }, textColor: c.mut, fontSize: 11, attributionLogo: false } as any,
      grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } },
      rightPriceScale: { borderColor: c.line }, timeScale: { borderColor: c.line, timeVisible: false },
    });
    const s: any = (chart as any).addCandlestickSeries({
      upColor: c.up, downColor: c.down, borderVisible: false, wickUpColor: c.up, wickDownColor: c.down,
    });
    const seen = new Set<number>();
    const data = candles.filter((x) => !seen.has(x.time) && seen.add(x.time)).sort((a, b) => a.time - b.time);
    s.setData(data);
    chart.timeScale().fitContent();
    const ro = new ResizeObserver(() => { if (ref.current) chart.applyOptions({ width: ref.current.clientWidth }); });
    if (ref.current) ro.observe(ref.current);
    return () => { ro.disconnect(); chart.remove(); };
  }, [candles, height, c]);
  return <div ref={ref} className="w-full" />;
}

export function fmtAxis(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e12) return `${+(v / 1e12).toFixed(1)} B`;
  if (a >= 1e9) return `${+(v / 1e9).toFixed(0)} mil M`;
  if (a >= 1e6) return `${+(v / 1e6).toFixed(0)} M`;
  return String(v);
}

function resolveColor(col: string): string {
  const m = /^var\((--[\w-]+)\)$/.exec(col || "");
  return m ? cssVar(m[1]) || col : col;
}

export function MultiLine({ data, lines, height = 260, yLabel }: { data: any[]; lines: { key: string; color: string; name?: string }[]; height?: number; yLabel?: string }) {
  const c = useThemeColors();
  const tt: any = { contentStyle: { background: c.panel, border: `1px solid ${c.line}`, borderRadius: 10, fontSize: 12, color: c.text } };
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
        <CartesianGrid stroke={c.grid} strokeDasharray="3 3" />
        <XAxis dataKey="date" tick={{ fill: c.mut, fontSize: 10 }} minTickGap={60} />
        <YAxis tick={{ fill: c.mut, fontSize: 10 }} domain={["auto", "auto"]} tickFormatter={fmtAxis} width={64} label={yLabel ? { value: yLabel, angle: -90, fill: c.mut, fontSize: 10 } : undefined} />
        <Tooltip {...tt} />
        {lines.map((l) => (
          <Line key={l.key} type="monotone" dataKey={l.key} name={l.name || l.key} stroke={resolveColor(l.color)}
            strokeWidth={1.6} dot={false} connectNulls />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function AreaLine({ data, dataKey, color, height = 240, name }: any) {
  const c = useThemeColors();
  const col = resolveColor(color || c.accent);
  const tt: any = { contentStyle: { background: c.panel, border: `1px solid ${c.line}`, borderRadius: 10, fontSize: 12, color: c.text } };
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
        <CartesianGrid stroke={c.grid} strokeDasharray="3 3" />
        <XAxis dataKey="date" tick={{ fill: c.mut, fontSize: 10 }} minTickGap={60} />
        <YAxis tick={{ fill: c.mut, fontSize: 10 }} domain={["auto", "auto"]} tickFormatter={fmtAxis} width={64} />
        <Tooltip {...tt} formatter={(v: any) => [Number(v).toLocaleString("es-ES", { maximumFractionDigits: 2 }), name || dataKey]} />
        <Area type="monotone" dataKey={dataKey} name={name || dataKey} stroke={col} fill={col} fillOpacity={0.16} strokeWidth={1.8} dot={false} connectNulls />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function Bars({ data, dataKey, color, height = 240, layout = "vertical" }: any) {
  const c = useThemeColors();
  const col = resolveColor(color || c.accent2);
  const tt: any = { contentStyle: { background: c.panel, border: `1px solid ${c.line}`, borderRadius: 10, fontSize: 12, color: c.text } };
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={layout} margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid stroke={c.grid} strokeDasharray="3 3" />
        <XAxis type={layout === "vertical" ? "number" : "category"} dataKey={layout === "vertical" ? undefined : "name"} tick={{ fill: c.mut, fontSize: 10 }} />
        <YAxis type={layout === "vertical" ? "category" : "number"} dataKey={layout === "vertical" ? "name" : undefined} tick={{ fill: c.mut, fontSize: 10 }} width={layout === "vertical" ? 130 : 50} />
        <Tooltip {...tt} />
        <Bar dataKey={dataKey} fill={col} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
