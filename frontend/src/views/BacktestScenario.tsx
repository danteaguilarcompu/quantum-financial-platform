import { useState } from "react";
import { api, fmt } from "../api";
import { AreaLine, Bars, MultiLine } from "../components/Charts";
import { Card, ErrorBox, Field, SectionTitle, Spinner, Stat, btnCls, btnGhost, inputCls } from "../components/ui";

/* ---------------- BACKTESTING ---------------- */
export function Backtesting() {
  const [symbol, setSymbol] = useState("SPY");
  const [strategy, setStrategy] = useState("sma_cross");
  const [range, setRange] = useState("5y");
  const [fast, setFast] = useState(20); const [slow, setSlow] = useState(50);
  const [fee, setFee] = useState(10); const [slip, setSlip] = useState(5);
  const [testStart, setTestStart] = useState("2023-01-01");
  const [useSplit, setUseSplit] = useState(true);
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState(""); const [loading, setLoading] = useState(false);

  const run = async () => {
    setErr(""); setLoading(true); setRes(null);
    try {
      setRes(await api.backtest({
        symbol, strategy, range,
        params: strategy === "sma_cross" ? { fast, slow } : strategy === "rsi_reversion" ? { period: 14, oversold: 30 } : strategy === "momentum" ? { lookback: 60 } : {},
        fee_bps: fee, slippage_bps: slip, test_start: useSplit ? testStart : null,
      }));
    } catch (e: any) { setErr(e.message); }
    finally { setLoading(false); }
  };

  const curve = res?.curve?.dates?.map((d: string, i: number) => ({ date: d, estrategia: res.curve.equity[i], benchmark: res.curve.benchmark[i] })) || [];
  const Metrics = ({ m, title }: any) => m && !m.warning && (
    <div>
      <div className="mb-2 text-sm font-semibold text-[var(--q-text)]">{title} <span className="font-normal text-[var(--q-mut)]">({m.start} → {m.end}, {m.sessions} sesiones)</span></div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Stat label="Rentabilidad total" value={`${fmt(m.total_return_pct)}%`} sub={`Benchmark ${fmt(m.benchmark_total_pct)}%`} />
        <Stat label="Anualizada" value={`${fmt(m.ann_return_pct)}%`} />
        <Stat label="Volatilidad" value={`${fmt(m.ann_vol_pct)}%`} />
        <Stat label="Max. drawdown" value={`${fmt(m.max_drawdown_pct)}%`} color="text-[var(--q-down)]" />
        <Stat label="Sharpe (RF=0)" value={fmt(m.sharpe_rf0, 2)} />
        <Stat label="Sortino (RF=0)" value={fmt(m.sortino_rf0, 2)} />
        <Stat label="Exposición" value={`${fmt(m.exposure_pct, 0)}%`} />
      </div>
    </div>
  );

  return (
    <div>
      <SectionTitle title="Backtesting Lab" sub="Sin look-ahead (señal en t → ejecución t+1), con comisiones y deslizamiento. Split train/test por fecha: la estrategia no se ajusta sobre el test. Solo datos históricos/simulados." />
      <Card className="mb-4 flex flex-wrap items-end gap-3 px-4 py-3">
        <Field label="Activo"><input className={inputCls} value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} /></Field>
        <Field label="Estrategia (ejemplo)">
          <select className={inputCls} value={strategy} onChange={(e) => setStrategy(e.target.value)}>
            <option value="buy_hold">Buy & hold</option><option value="sma_cross">Cruce SMA</option>
            <option value="rsi_reversion">Reversión RSI</option><option value="momentum">Momento 60s</option>
          </select>
        </Field>
        <Field label="Rango">
          <select className={inputCls} value={range} onChange={(e) => setRange(e.target.value)}>
            <option value="2y">2y</option><option value="5y">5y</option><option value="max">Máx.</option>
          </select>
        </Field>
        {strategy === "sma_cross" && <>
          <Field label="SMA rápida"><input type="number" className={`${inputCls} w-20`} value={fast} onChange={(e) => setFast(+e.target.value)} /></Field>
          <Field label="SMA lenta"><input type="number" className={`${inputCls} w-20`} value={slow} onChange={(e) => setSlow(+e.target.value)} /></Field>
        </>}
        <Field label="Comisión (bps)"><input type="number" className={`${inputCls} w-20`} value={fee} onChange={(e) => setFee(+e.target.value)} /></Field>
        <Field label="Deslizamiento (bps)"><input type="number" className={`${inputCls} w-24`} value={slip} onChange={(e) => setSlip(+e.target.value)} /></Field>
        <label className="flex items-center gap-2 pb-2 text-sm text-[var(--q-text2)]">
          <input type="checkbox" checked={useSplit} onChange={(e) => setUseSplit(e.target.checked)} /> Split train/test
        </label>
        {useSplit && <Field label="Test desde"><input type="date" className={inputCls} value={testStart} onChange={(e) => setTestStart(e.target.value)} /></Field>}
        <button className={btnCls} onClick={run} disabled={loading}>Ejecutar backtest</button>
      </Card>
      {loading && <Spinner text="Ejecutando sobre histórico real…" />}
      {err && <ErrorBox error={err} />}
      {res && (
        <>
          <div className="mb-3 flex flex-wrap gap-2 text-xs text-[var(--q-mut)]">
            <span className="rounded bg-[var(--q-panel2)] px-2 py-1">Cambios de posición: {res.n_trades_position_changes}</span>
            <span className="rounded bg-[var(--q-panel2)] px-2 py-1">Días expuestos en positivo: {fmt(res.win_rate_exposed_days_pct, 1)}%</span>
            <span className="rounded bg-[var(--q-panel2)] px-2 py-1">Método: {res.method}</span>
          </div>
          <Metrics m={res.full} title="Completo" />
          {res.train && <div className="mt-4"><Metrics m={res.train} title="Entrenamiento (antes del split)" /></div>}
          {res.test && <div className="mt-4"><Metrics m={res.test} title="Test (fuera de muestra respecto al split declarado)" /></div>}
          <Card className="mt-4 px-3 py-3">
            <div className="mb-1 px-1 text-sm font-medium text-[var(--q-text2)]">Curva de capital (estrategia vs buy&hold = 1)</div>
            <MultiLine data={curve} height={260} lines={[{ key: "estrategia", color: "var(--q-accent)", name: "Estrategia" }, { key: "benchmark", color: "var(--q-mut)", name: "Buy & hold" }]} />
            <p className="px-1 text-xs text-amber-300/90">{res.limitations.join(" · ")}</p>
          </Card>
        </>
      )}
    </div>
  );
}

/* ---------------- SCENARIO LAB ---------------- */
type Var = { name: string; shock_pct: number; std_pct: number; elasticity: number };

export function ScenarioLab() {
  const [base, setBase] = useState(100);
  const [vars, setVars] = useState<Var[]>([
    { name: "Tipos de interés (+pp)", shock_pct: 2, std_pct: 0.5, elasticity: -6 },
    { name: "Precio del petróleo", shock_pct: 20, std_pct: 10, elasticity: -0.4 },
    { name: "Euro frente a dólar", shock_pct: 5, std_pct: 3, elasticity: 0.8 },
  ]);
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState(""); const [loading, setLoading] = useState(false);

  const upd = (i: number, k: keyof Var, v: any) => setVars(vars.map((x, j) => j === i ? { ...x, [k]: v } : x));
  const run = async () => {
    setErr(""); setLoading(true);
    try { setRes(await api.scenario({ base_value: base, variables: vars, sims: 5000, seed: 42 })); }
    catch (e: any) { setErr(e.message); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <SectionTitle title="Scenario Lab" sub="Escenarios condicionados por tus hipótesis. Las elasticidades las defines tú (editables): el backend no inventa coeficientes econométricos. Fórmula: Impacto% = Σ elasticidad × shock." />
      <Card className="mb-4 px-4 py-4">
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <Field label="Valor base (índice/beneficio/precio)">
            <input type="number" className={`${inputCls} w-36`} value={base} onChange={(e) => setBase(+e.target.value)} />
          </Field>
          <span className="pb-2 text-xs text-[var(--q-mut)]">Ejemplo pre-cargado = hipótesis ilustrativa, no estimación. Edítala antes de concluir nada.</span>
        </div>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase tracking-wider text-[var(--q-mut)]">
              <th className="pb-2 pr-3">Variable</th><th className="pb-2 pr-3">Shock medio %</th><th className="pb-2 pr-3">Incertidumbre (σ %)</th>
              <th className="pb-2 pr-3">Elasticidad (tu hipótesis)</th><th className="pb-2"></th>
            </tr></thead>
            <tbody>
              {vars.map((v, i) => (
                <tr key={i} className="border-t border-[var(--q-line2)]">
                  <td className="py-2 pr-3"><input className={`${inputCls} w-52`} value={v.name} onChange={(e) => upd(i, "name", e.target.value)} /></td>
                  <td className="py-2 pr-3"><input type="number" step="0.5" className={`${inputCls} w-28`} value={v.shock_pct} onChange={(e) => upd(i, "shock_pct", +e.target.value)} /></td>
                  <td className="py-2 pr-3"><input type="number" step="0.5" className={`${inputCls} w-28`} value={v.std_pct} onChange={(e) => upd(i, "std_pct", +e.target.value)} /></td>
                  <td className="py-2 pr-3"><input type="number" step="0.1" className={`${inputCls} w-32`} value={v.elasticity} onChange={(e) => upd(i, "elasticity", +e.target.value)} /></td>
                  <td className="py-2"><button className={btnGhost} onClick={() => setVars(vars.filter((_, j) => j !== i))}>Quitar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={btnGhost} onClick={() => setVars([...vars, { name: "Nueva variable", shock_pct: 0, std_pct: 5, elasticity: 0 }])}>+ Añadir variable</button>
          <button className={btnCls} onClick={run} disabled={loading}>Simular (Monte Carlo, 5000)</button>
        </div>
      </Card>
      {loading && <Spinner text="Simulando escenarios…" />}
      {err && <ErrorBox error={err} />}
      {res && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Stat label="Percentil 5 (adverso)" value={fmt(res.distribution.p5)} />
            <Stat label="Percentil 25" value={fmt(res.distribution.p25)} />
            <Stat label="Mediana (central)" value={fmt(res.distribution.p50)} />
            <Stat label="Percentil 75" value={fmt(res.distribution.p75)} />
            <Stat label="Percentil 95 (optimista)" value={fmt(res.distribution.p95)} />
            <Stat label="P(caer bajo base)" value={`${fmt(res.distribution.prob_below_base_pct, 1)}%`} />
          </div>
          <Card className="mt-4 px-4 py-4">
            <div className="mb-1 text-sm font-semibold text-[var(--q-text)]">Sensibilidad: impacto de +1σ por variable (tornado)</div>
            <Bars data={res.sensitivity_tornado.map((s: any) => ({ name: s.variable, impact: s["impact_of_+1sd_pct"] }))} dataKey="impact" height={220} />
            <p className="mt-2 text-xs text-[var(--q-mut)]">Fórmula: {res.formula}. Supuestos declarados: {JSON.stringify(res.assumptions_declared)}</p>
            <p className="mt-1 text-xs text-amber-300/90">{res.limitations.join(" · ")}</p>
          </Card>
        </>
      )}
    </div>
  );
}
