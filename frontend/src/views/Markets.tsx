import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api, fmt, pctColor } from "../api";
import { CandleChart, MultiLine } from "../components/Charts";
import { Badge, Card, ErrorBox, Field, Panel, SectionTitle, SourceNote, Spinner, Stat, btnCls, btnGhost, inputCls } from "../components/ui";
import { getPrefs } from "../prefs";

const RANGES = [["1mo", "1 mes"], ["3mo", "3 meses"], ["6mo", "6 meses"], ["1y", "1 año"], ["2y", "2 años"], ["5y", "5 años"], ["max", "Máximo"]];
const INTERVALS = [["1d", "Diario"], ["5d", "Semanal"], ["1wk", "Semanal (1wk)"], ["1mo", "Mensual"]];

export default function Markets({ initialSymbol, onSymbolConsumed }: { initialSymbol?: string; onSymbolConsumed?: () => void }) {
  const [symbol, setSymbol] = useState(initialSymbol || getPrefs().defaultSymbol || "AAPL");
  const [range, setRange] = useState(getPrefs().defaultRange || "2y");
  const [interval, setInterval] = useState("1d");
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<any[]>([]);
  const [compareInput, setCompareInput] = useState("^GSPC,SPY,QQQ");
  const [compare, setCompare] = useState<any>(null);
  const [cmpErr, setCmpErr] = useState("");

  const load = useCallback(async (sym: string, r = range, iv = interval) => {
    setLoading(true); setErr("");
    try { setData(await api.market(sym, r, iv)); }
    catch (e: any) { setData(null); setErr(e.message); }
    finally { setLoading(false); }
  }, [range, interval]);

  useEffect(() => { load(symbol); }, []); // carga inicial
  useEffect(() => { if (initialSymbol && initialSymbol !== symbol) { setSymbol(initialSymbol); load(initialSymbol); onSymbolConsumed?.(); } }, [initialSymbol]);

  const search = async () => {
    if (!query.trim()) return;
    try { setHits((await api.marketSearch(query)).items || []); } catch (e: any) { setErr(e.message); }
  };

  const doCompare = async () => {
    setCmpErr("");
    const syms = compareInput.split(",").map((s) => s.trim()).filter(Boolean);
    try { setCompare(await api.marketCompare(syms, range)); }
    catch (e: any) { setCmpErr(e.message); }
  };

  const sm = data?.summary;
  const chartData = data ? data.dates.map((d: string, i: number) => ({
    date: d, close: data.candles[i]?.close, sma20: data.indicators.sma20[i], sma50: data.indicators.sma50[i],
    rsi: data.indicators.rsi[i], macd: data.indicators.macd[i],
    boll_up: data.indicators.boll_up[i], boll_low: data.indicators.boll_low[i],
  })) : [];
  const cmpData = compare ? compare.dates.map((d: string, i: number) => {
    const row: any = { date: d };
    Object.keys(compare.series_rebased100).forEach((k) => { row[k] = compare.series_rebased100[k][i]; });
    return row;
  }) : [];

  return (
    <div>
      <SectionTitle title="Market Intelligence" sub="Búsqueda, velas, volumen e indicadores (SMA, RSI, MACD, Bollinger). Precios con retraso: no se afirma tiempo real." />
      <Panel title="Consola del activo" sub="Símbolo, rango e intervalo. Las velas son las protagonistas: todo lo demás orbita alrededor de la serie." className="mb-4">
        <div className="flex flex-wrap items-end gap-3 px-4 py-3">
        <Field label="Símbolo">
          <input className={inputCls} value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && load(symbol)} placeholder="AAPL, ^GSPC, EURUSD=X…" />
        </Field>
        <Field label="Rango">
          <select className={inputCls} value={range} onChange={(e) => { setRange(e.target.value); load(symbol, e.target.value, interval); }}>
            {RANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Intervalo">
          <select className={inputCls} value={interval} onChange={(e) => { setInterval(e.target.value); load(symbol, range, e.target.value); }}>
            {INTERVALS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <button className={btnCls} onClick={() => load(symbol)} disabled={loading}>Cargar activo</button>
        <div className="flex items-end gap-2">
          <Field label="Buscar símbolo">
            <input className={inputCls} value={query} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && search()} placeholder="nvidia, apple, iberdrola…" />
          </Field>
          <button className={btnGhost} onClick={search}><Search className="mr-1 inline h-4 w-4" />Buscar</button>
        </div>
        {hits.length > 0 && (
          <div className="flex w-full flex-wrap gap-2">
            {hits.map((h: any) => (
              <button key={h.symbol} className={btnGhost} onClick={() => { setSymbol(h.symbol); load(h.symbol); }}>
                <b>{h.symbol}</b> <span className="text-[var(--q-mut)]">{h.name} · {h.exchange}</span>
              </button>
            ))}
          </div>
        )}
        </div>
      </Panel>

      {loading && <Spinner text="Descargando serie histórica del proveedor…" />}
      {err && <ErrorBox error={err} />}
      {data && sm && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
            <Stat label="Último precio" value={fmt(sm.last)} sub={`${data.meta.currency || ""} · ${sm.last_date}`} />
            <Stat label="1 sesión" value={`${fmt(sm.change_1d_pct)}%`} color={pctColor(sm.change_1d_pct)} />
            <Stat label="1 semana" value={`${fmt(sm.change_1w_pct)}%`} color={pctColor(sm.change_1w_pct)} />
            <Stat label="1 mes" value={`${fmt(sm.change_1m_pct)}%`} color={pctColor(sm.change_1m_pct)} />
            <Stat label="3 meses" value={`${fmt(sm.change_3m_pct)}%`} color={pctColor(sm.change_3m_pct)} />
            <Stat label="1 año" value={`${fmt(sm.change_1y_pct)}%`} color={pctColor(sm.change_1y_pct)} />
            <Stat label="Volatilidad ann." value={sm.volatility_ann_pct != null ? `${fmt(sm.volatility_ann_pct)}%` : "—"} sub={`${sm.sessions} sesiones`} />
            <Stat label="RSI(14)" value={fmt(sm.rsi14, 1)} sub={data.sector} />
          </div>
          <Panel title={data.symbol} sub={`${data.meta.exchange || ""} · máx. ${fmt(sm.high_period)} · mín. ${fmt(sm.low_period)} · 52 sem. ${fmt(data.meta.fiftyTwoWeekHigh)} / ${fmt(data.meta.fiftyTwoWeekLow)}`}
            right={<div className="flex items-center gap-2">
              <Badge tone={sm.change_1d_pct >= 0 ? "up" : "down"}>{fmt(sm.change_1d_pct)}% · 1 sesión</Badge>
              <Badge tone="accent">RSI {fmt(sm.rsi14, 0)}</Badge>
              <span className="hidden text-xs text-[var(--q-mut)] md:inline">{sm.first_date} → {sm.last_date}</span>
            </div>}>
            <div className="px-3 pb-3 pt-2">
              <CandleChart candles={data.candles} height={420} />
              <SourceNote source={data.source} fetchedAt={data.fetched_at} stale={data.stale} warning={data.warning} />
            </div>
          </Panel>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <Card className="px-3 py-3">
              <div className="mb-1 px-1 text-sm font-medium text-[var(--q-text2)]">Precio, SMA20/50 y bandas de Bollinger</div>
              <MultiLine data={chartData} lines={[
                { key: "close", color: "var(--q-accent)", name: "Cierre" }, { key: "sma20", color: "var(--q-accent2)", name: "SMA20" },
                { key: "sma50", color: "#f59e0b", name: "SMA50" }, { key: "boll_up", color: "var(--q-mut2)", name: "Bollinger sup." },
                { key: "boll_low", color: "var(--q-mut2)", name: "Bollinger inf." }]} height={230} />
            </Card>
            <Card className="px-3 py-3">
              <div className="mb-1 px-1 text-sm font-medium text-[var(--q-text2)]">RSI(14) y MACD</div>
              <MultiLine data={chartData} lines={[
                { key: "rsi", color: "#22c55e", name: "RSI14" }, { key: "macd", color: "#ef4444", name: "MACD" }]} height={230} />
            </Card>
          </div>
        </>
      )}

      <Card className="mt-4 px-4 py-4">
        <div className="mb-2 flex flex-wrap items-end gap-3">
          <Field label="Comparar (separados por comas, máx. 6)">
            <input className={`${inputCls} w-80`} value={compareInput} onChange={(e) => setCompareInput(e.target.value)} />
          </Field>
          <button className={btnCls} onClick={doCompare}>Comparar (base 100)</button>
        </div>
        {cmpErr && <ErrorBox error={cmpErr} />}
        {compare && (cmpData.length ? (
          <>
            <MultiLine data={cmpData} height={260} yLabel="Base 100"
              lines={Object.keys(compare.series_rebased100).map((k, i) => ({ key: k, color: ["var(--q-accent)", "#22c55e", "var(--q-accent2)", "#f59e0b", "#ef4444", "#38bdf8"][i % 6], name: k }))} />
            <p className="mt-1 text-xs text-[var(--q-mut)]">{compare.note} {Object.entries(compare.errors || {}).map(([k, v]: any) => `${k}: ${v}`).join(" · ")}</p>
          </>
        ) : <p className="py-6 text-sm text-[var(--q-mut)]">Sin series comparables.</p>)}
      </Card>
    </div>
  );
}
