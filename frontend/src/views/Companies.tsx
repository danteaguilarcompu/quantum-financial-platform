import { useState } from "react";
import { Search } from "lucide-react";
import { api, fmt, fmtBig } from "../api";
import { AreaLine } from "../components/Charts";
import { Badge, Card, ErrorBox, Field, SectionTitle, Spinner, Stat, btnCls, btnGhost, inputCls } from "../components/ui";

const LABELS: Record<string, string> = {
  revenue: "Ingresos", net_income: "Beneficio neto", operating_income: "Resultado operativo",
  gross_profit: "Beneficio bruto", assets: "Activos", liabilities: "Pasivos", equity: "Patrimonio neto",
  cash: "Efectivo", ocf: "Flujo operativo", capex: "Capex (pagos)", eps_diluted: "EPS diluido",
  shares: "Acciones en circulación", debt_long: "Deuda a largo plazo", debt_current: "Deuda circulante",
};

export default function Companies() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<any[]>([]);
  const [data, setData] = useState<any>(null);
  const [second, setSecond] = useState<any>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"single" | "compareSecond">("single");

  const search = async () => {
    setErr("");
    try { setHits((await api.companySearch(q)).items || []); }
    catch (e: any) { setErr(e.message); }
  };

  const load = async (ticker: string, asSecond = false) => {
    setErr(""); setLoading(true);
    try {
      const r = await api.company(ticker);
      if (asSecond) setSecond(r); else { setData(r); setSecond(null); }
    } catch (e: any) { setErr(e.message); }
    finally { setLoading(false); }
  };

  const revenueChart = (d: any) => (d?.series_annual?.revenue || []).map((x: any) => ({ date: x.period_end, value: x.value / 1e9 }));

  const renderCompany = (d: any, title: string) => (
    <Card className="px-4 py-4">
      <div className="text-base font-semibold text-[var(--q-text)]">{d.name} <span className="text-[var(--q-mut)]">({d.ticker} · CIK {d.cik})</span></div>
      <p className="mt-1 text-xs text-[var(--q-mut)]">Fuente: {d.source} · Obtenido {d.fetched_at?.replace("T", " ").slice(0, 19)} UTC · {d.period_warning}</p>
      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Object.entries(LABELS).map(([k]) => {
          const v = d.latest?.[k];
          return (
            <Stat key={k} label={LABELS[k]}
              value={v?.value != null ? (k === "eps_diluted" ? fmt(v.value) : fmtBig(v.value)) : "—"}
              sub={v?.period_end ? `${v.form} · ${v.period_end}` : "sin dato anual"} />
          );
        })}
      </div>
      <div className="mt-4 overflow-x-auto scroll-thin">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs uppercase tracking-wider text-[var(--q-mut)]">
            <th className="py-2 pr-4">Ratio (calculado en backend)</th><th className="py-2 pr-4">Valor</th><th className="py-2">Definición / aviso</th>
          </tr></thead>
          <tbody className="divide-y divide-[var(--q-line2)]">
            {Object.entries(d.ratios || {}).map(([k, r]: any) => (
              <tr key={k}>
                <td className="py-2 pr-4 font-medium text-[var(--q-text2)]">{k}</td>
                <td className="py-2 pr-4 tabular-nums text-[var(--q-text)]">{r.value != null ? fmt(r.value, k === "per" ? 1 : 4) : "—"}</td>
                <td className="py-2 text-[var(--q-mut)]">{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex items-center gap-2 text-sm font-medium text-[var(--q-text2)]">Ingresos anuales 10-K (miles de millones US$) <Badge tone="accent">SEC EDGAR · anual</Badge></div>
      {revenueChart(d).length ? <AreaLine data={revenueChart(d)} dataKey="value" name={`Ingresos ${title}`} height={220} />
        : <p className="py-4 text-sm text-[var(--q-mut)]">Sin serie anual de ingresos en SEC para esta compañía.</p>}
    </Card>
  );

  return (
    <div>
      <SectionTitle title="Company Intelligence" sub="Fundamentales SEC EDGAR (XBRL). Cada cifra lleva periodo y formulario; los ratios de mercado usan precio Yahoo etiquetado." />
      <Card className="mb-4 flex flex-wrap items-end gap-3 px-4 py-3">
        <Field label="Buscar empresa (SEC)">
          <input className={`${inputCls} w-72`} value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && search()} placeholder="nvidia, apple, microsoft…" />
        </Field>
        <button className={btnGhost} onClick={search}><Search className="mr-1 inline h-4 w-4" />Buscar</button>
        <Field label="Ticker directo">
          <input className={inputCls} placeholder="NVDA" onKeyDown={(e: any) => e.key === "Enter" && load(e.currentTarget.value)} />
        </Field>
        <div className="flex gap-2 pb-0.5">
          {["NVDA", "AMD", "INTC", "AAPL", "MSFT"].map((t) => (
            <button key={t} className={btnGhost} onClick={() => load(t)}>{t}</button>
          ))}
        </div>
      </Card>
      {hits.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {hits.map((h: any) => (
            <button key={h.ticker} className={btnGhost}
              onClick={() => (mode === "compareSecond" && data ? load(h.ticker, true) : load(h.ticker))}>
              <b>{h.ticker}</b> <span className="text-[var(--q-mut)]">{h.name}</span>
            </button>
          ))}
        </div>
      )}
      {loading && <Spinner text="Leyendo XBRL en SEC EDGAR…" />}
      {err && <ErrorBox error={err} />}
      {data && (
        <>
          <div className="mb-3 flex items-center gap-3">
            <button className={mode === "single" ? btnCls : btnGhost} onClick={() => setMode("single")}>Una empresa</button>
            <button className={mode === "compareSecond" ? btnCls : btnGhost} onClick={() => setMode("compareSecond")}>Comparar con segunda (busca arriba)</button>
            <span className="text-xs text-[var(--q-mut)]">Sector típico: semiconductores = NVDA / AMD / INTC</span>
          </div>
          <div className={second ? "grid gap-4 xl:grid-cols-2" : ""}>
            {renderCompany(data, data.ticker)}
            {second && renderCompany(second, second.ticker)}
          </div>
          {second && <p className="mt-2 text-xs text-[var(--q-mut)]">Compara valoración (PER), crecimiento de ingresos (serie), ROE/márgenes y deuda/patrimonio entre ambas fichas. Los periodos 10-K pueden diferir: revísalos en cada Stat.</p>}
        </>
      )}
    </div>
  );
}
