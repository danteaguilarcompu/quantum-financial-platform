import { useState } from "react";
import { api, fmt } from "../api";
import { Bars, MultiLine } from "../components/Charts";
import { Card, ErrorBox, Field, SectionTitle, Spinner, Stat, btnCls, btnGhost, inputCls } from "../components/ui";

function KV({ obj }: { obj: any }) {
  if (!obj || typeof obj !== "object") return <span className="text-[var(--q-text2)]">{String(obj ?? "—")}</span>;
  return (
    <div className="space-y-1 text-sm">
      {Object.entries(obj).map(([k, v]: any) => (
        <div key={k} className="flex justify-between gap-4 border-b border-[var(--q-line2)] py-1">
          <span className="text-[var(--q-mut)]">{k}</span>
          <span className="text-right tabular-nums text-[var(--q-text2)]">{typeof v === "object" ? JSON.stringify(v) : fmt(v, 4)}</span>
        </div>
      ))}
    </div>
  );
}

export default function QuantLab() {
  const [symbol, setSymbol] = useState("SPY");
  const [model, setModel] = useState("stats");
  const [range, setRange] = useState("5y");
  const [result, setResult] = useState<any>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const [xs, setXs] = useState("NVDA");
  const [ys, setYs] = useState("^GSPC");
  const [corr, setCorr] = useState<any>(null);
  const [pcaSyms, setPcaSyms] = useState("AAPL,MSFT,NVDA,AMZN");
  const [pca, setPca] = useState<any>(null);

  const run = async () => {
    setErr(""); setLoading(true); setResult(null);
    try { setResult(await api.quantAnalyze({ symbol, range, model, sims: 2000, p_order: 5, horizon: 10, seed: 42 })); }
    catch (e: any) { setErr(e.message); }
    finally { setLoading(false); }
  };
  const runCorr = async () => {
    setErr("");
    try { setCorr(await api.quantCorrelate({ x_symbol: xs, y_symbol: ys, range: "5y" })); }
    catch (e: any) { setErr(e.message); }
  };
  const runPca = async () => {
    setErr("");
    try { setPca(await api.quantPca({ symbols: pcaSyms.split(",").map((s) => s.trim()).filter(Boolean), range: "3y" })); }
    catch (e: any) { setErr(e.message); }
  };

  const s = result?.stats;
  const ewma = result?.ewma_volatility;
  const ewmaData = ewma?.series_dates?.map((d: string, i: number) => ({ date: d, vol: ewma.series_vol_pct[i] })) || [];

  return (
    <div>
      <SectionTitle title="Quant Lab" sub="Estadística y modelos ejecutados en backend (NumPy/SciPy). Se muestran hipótesis, parámetros, métricas y limitaciones. Ningún resultado es una certeza futura." />
      <Card className="mb-4 flex flex-wrap items-end gap-3 px-4 py-3">
        <Field label="Activo">
          <input className={inputCls} value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} />
        </Field>
        <Field label="Modelo">
          <select className={inputCls} value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="stats">Descriptiva + EWMA + anomalías</option>
            <option value="ar">AR(5) por OLS (pronóstico ilustrativo)</option>
            <option value="montecarlo">Monte Carlo GBM (2000 sims)</option>
            <option value="kmeans">Clustering k-means (retornos, k=3)</option>
          </select>
        </Field>
        <Field label="Rango">
          <select className={inputCls} value={range} onChange={(e) => setRange(e.target.value)}>
            <option value="2y">2 años</option><option value="5y">5 años</option><option value="max">Máximo</option>
          </select>
        </Field>
        <button className={btnCls} onClick={run} disabled={loading}>Ejecutar modelo</button>
        <span className="pb-2 text-xs text-[var(--q-mut)]">Fuente: Yahoo (con retraso). Hipótesis: retornos históricos como muestra.</span>
      </Card>
      {loading && <Spinner text="Calculando en backend…" />}
      {err && <ErrorBox error={err} />}
      {result && s && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
            <Stat label="Observaciones" value={s.n} sub="retornos diarios" />
            <Stat label="Media diaria" value={`${fmt(s.mean_pct)}%`} />
            <Stat label="Desv. estándar" value={`${fmt(s.std_pct)}%`} />
            <Stat label="Volatilidad ann." value={`${fmt(s.volatility_ann_pct)}%`} />
            <Stat label="VaR hist. 95%" value={`${fmt(s.var95_hist_pct)}%`} sub="pérdida diaria histórica" />
            <Stat label="VaR hist. 99%" value={`${fmt(s.var99_hist_pct)}%`} />
            <Stat label="Asimetría" value={fmt(s.skewness)} />
            <Stat label="Curtosis exceso" value={fmt(s.excess_kurtosis)} sub={`Shapiro p=${fmt(s.shapiro_p, 4)}`} />
            <Stat label="Anomalías |z|>3" value={s.anomalies_z3} sub={(s.anomaly_dates || []).slice(0, 4).join(", ")} />
            <Stat label="Autocorr. lag1" value={fmt(s.autocorrelation?.["1"])} sub={`lag2 ${fmt(s.autocorrelation?.["2"])} · lag5 ${fmt(s.autocorrelation?.["5"])}`} />
          </div>
          {s.quantiles_pct && (
            <Card className="mt-4 px-3 py-3">
              <div className="mb-1 px-1 text-sm font-medium text-[var(--q-text2)]">Distribución de retornos diarios — cuantiles (%)</div>
              <Bars data={Object.entries(s.quantiles_pct).map(([k, v]: any) => ({ name: `q${Number(k)}`, value: +(Number(v)).toFixed(3) }))}
                dataKey="value" height={170} layout="horizontal" color="#38bdf8" />
              <p className="px-1 text-xs text-[var(--q-mut)]">Colas anchas (q01/q99 alejados) ⇒ cuantiles extremos importan más que la media.</p>
            </Card>
          )}
          {ewmaData.length > 0 && (
            <Card className="mt-4 px-3 py-3">
              <div className="mb-1 px-1 text-sm font-medium text-[var(--q-text2)]">Volatilidad EWMA anualizada % (λ={ewma.lambda}) — descriptiva, no GARCH-MLE</div>
              <MultiLine data={ewmaData} lines={[{ key: "vol", color: "var(--q-accent2)", name: "Vol EWMA %" }]} height={200} />
            </Card>
          )}
          {result.model && (
            <Card className="mt-4 px-4 py-4">
              <div className="mb-2 text-sm font-semibold text-[var(--q-text)]">Resultado del modelo: {model}</div>
              {model === "montecarlo" && result.model.terminal_percentiles ? (
                <KV obj={result.model.terminal_percentiles} />
              ) : model === "kmeans" && result.model.clusters ? (
                <KV obj={result.model.clusters} />
              ) : model === "ar" && result.model.forecast_next ? (
                <div>
                  <p className="mb-2 text-sm text-[var(--q-mut)]">Pronóstico incondicional AR(5) (siguientes valores del precio, sin intervalos):</p>
                  <div className="flex flex-wrap gap-2">{result.model.forecast_next.map((v: number, i: number) => <span key={i} className="rounded bg-[var(--q-panel2)] px-2 py-1 text-sm tabular-nums text-[var(--q-text2)]">t+{i + 1}: {fmt(v)}</span>)}</div>
                  <div className="mt-3"><KV obj={{ R2: result.model.in_sample?.r2, resid_std: result.model.in_sample?.resid_std }} /></div>
                </div>
              ) : <KV obj={result.model} />}
              <p className="mt-3 text-xs text-amber-300/90">{(result.model.limitations || []).join(" · ")}</p>
            </Card>
          )}
          <Card className="mt-4 px-4 py-4">
            <div className="mb-2 text-sm font-semibold text-[var(--q-text)]">Cuantiles de retornos diarios (%)</div>
            <KV obj={s.quantiles_pct} />
            <p className="mt-2 text-xs text-[var(--q-mut)]">Limitaciones: {(s.limitations || []).join(" · ")}</p>
          </Card>
        </>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card className="px-4 py-4">
          <div className="mb-1 text-sm font-semibold text-[var(--q-text)]">Correlación + regresión (retornos diarios)</div>
          <p className="mb-3 text-xs text-[var(--q-mut)]">Hipótesis nula: r=0. Se reporta R² y p-valores. Asociación ≠ causalidad.</p>
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <Field label="X"><input className={inputCls} value={xs} onChange={(e) => setXs(e.target.value.toUpperCase())} /></Field>
            <Field label="Y"><input className={inputCls} value={ys} onChange={(e) => setYs(e.target.value.toUpperCase())} /></Field>
            <button className={btnGhost} onClick={runCorr}>Calcular</button>
          </div>
          {corr?.result && (
            <div>
              <div className="grid grid-cols-3 gap-3">
                <Stat label="Pearson r" value={fmt(corr.result.pearson_r)} sub={`p=${fmt(corr.result.pearson_p, 4)}`} />
                <Stat label="Spearman ρ" value={fmt(corr.result.spearman_rho)} sub={`p=${fmt(corr.result.spearman_p, 4)}`} />
                <Stat label="R² (Y~X)" value={fmt(corr.result.regression_y_on_x?.r2)} sub={`n=${corr.result.n} obs. comunes`} />
              </div>
              <p className="mt-2 text-xs text-amber-300/90">{corr.result.causality_note}</p>
              <div className="mt-2"><KV obj={corr.result.regression_y_on_x?.coefficients} /></div>
            </div>
          )}
        </Card>

        <Card className="px-4 py-4">
          <div className="mb-1 text-sm font-semibold text-[var(--q-text)]">PCA sobre retornos (componentes principales)</div>
          <p className="mb-3 text-xs text-[var(--q-mut)]">Retornos estandarizados, SVD. Las cargas describen la muestra, no causalidad.</p>
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <Field label="Activos (coma)">
              <input className={`${inputCls} w-64`} value={pcaSyms} onChange={(e) => setPcaSyms(e.target.value)} />
            </Field>
            <button className={btnGhost} onClick={runPca}>Ejecutar PCA</button>
          </div>
          {pca?.components ? (
            <div>
              <Bars data={pca.components.map((c: any) => ({ name: c.component, variance: +(c.variance_share * 100).toFixed(2) }))} dataKey="variance" height={180} layout="horizontal" color="var(--q-accent)" />
              <p className="text-xs text-[var(--q-mut)]">Varianza explicada acumulada (3 PCs): {fmt(pca.cumulative_variance * 100, 1)}% · n={pca.n}</p>
              <div className="mt-2"><KV obj={Object.fromEntries(pca.components.map((c: any) => [`${c.component} cargas`, c.loadings]))} /></div>
            </div>
          ) : <p className="py-4 text-sm text-[var(--q-mut)]">Sin ejecutar.</p>}
        </Card>
      </div>
    </div>
  );
}
