import { useEffect, useState } from "react";
import { Bell, FileText, Settings as SettingsIcon } from "lucide-react";
import { api, fmt } from "../api";
import { Card, ErrorBox, Field, SectionTitle, Spinner, Stat, btnCls, btnGhost, inputCls } from "../components/ui";
import AppearancePanel from "./Personalization";

/* ---------------- PORTFOLIO ---------------- */
export function PortfolioSim() {
  const [list, setList] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [name, setName] = useState("Mi cartera de investigación");
  const [cash, setCash] = useState(100000);
  const [sym, setSym] = useState("AAPL"); const [side, setSide] = useState("buy"); const [qty, setQty] = useState(10);
  const [err, setErr] = useState(""); const [loading, setLoading] = useState(false);

  const refreshList = async () => { try { setList((await api.portfolios()).items || []); } catch {} };
  const open = async (id: number) => {
    setErr(""); setLoading(true);
    try { setSelected(await api.portfolio(id)); }
    catch (e: any) { setErr(e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { refreshList(); }, []);

  const create = async () => {
    setErr("");
    try { const r = await api.createPortfolio(name, cash); await refreshList(); await open(r.id); }
    catch (e: any) { setErr(e.message); }
  };
  const trade = async () => {
    setErr("");
    try { await api.addTrade(selected.portfolio.id, { symbol: sym, side, qty }); await open(selected.portfolio.id); }
    catch (e: any) { setErr(e.message); }
  };

  return (
    <div>
      <SectionTitle title="Portfolio Simulator" sub="Dinero virtual, sin brokers ni cuentas reales. Valoración con último precio Yahoo disponible (con retraso); la exposición sectorial usa una clasificación curada limitada." />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="px-4 py-4">
          <div className="mb-3 text-sm font-semibold text-[var(--q-text)]">Carteras virtuales</div>
          {list.map((p: any) => (
            <button key={p.id} onClick={() => open(p.id)} className="mb-2 flex w-full items-center justify-between rounded-lg border border-[var(--q-line)] bg-[var(--q-panel2)] px-3 py-2 text-left hover:border-[var(--q-accent)]">
              <span className="text-[var(--q-text2)]">{p.name}</span><span className="text-xs text-[var(--q-mut)]">#{p.id} · {fmt(p.cash, 0)}</span>
            </button>
          ))}
          {!list.length && <p className="text-sm text-[var(--q-mut)]">Sin carteras. Crea la primera:</p>}
          <div className="mt-3 space-y-3">
            <Field label="Nombre"><input className={`${inputCls} w-full`} value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Efectivo virtual inicial"><input type="number" className={`${inputCls} w-full`} value={cash} onChange={(e) => setCash(+e.target.value)} /></Field>
            <button className={btnCls} onClick={create}>Crear cartera</button>
          </div>
        </Card>
        <Card className="px-4 py-4 xl:col-span-2">
          {loading && <Spinner />}
          {err && <ErrorBox error={err} />}
          {!selected && !loading && <p className="py-8 text-sm text-[var(--q-mut)]">Selecciona o crea una cartera para ver posiciones y registrar operaciones simuladas.</p>}
          {selected && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <Stat label="Valor total (virtual)" value={fmt(selected.total_value)} sub={selected.portfolio.name} />
                <Stat label="Efectivo" value={fmt(selected.cash)} sub="tras operaciones registradas" />
                <Stat label="Posiciones" value={selected.positions.length} sub={selected.errors.length ? `Errores: ${selected.errors.join(" · ")}` : "sin errores de precio"} />
              </div>
              <div className="mt-4 overflow-x-auto scroll-thin">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs uppercase tracking-wider text-[var(--q-mut)]"><th className="py-2 pr-3">Activo</th><th className="py-2 pr-3">Cantidad</th><th className="py-2 pr-3">Precio</th><th className="py-2 pr-3">Valor</th><th className="py-2">Sector</th></tr></thead>
                  <tbody className="divide-y divide-[var(--q-line2)]">
                    {selected.positions.map((p: any) => (
                      <tr key={p.symbol}><td className="py-2 pr-3 font-medium text-[var(--q-text)]">{p.symbol}</td><td className="py-2 pr-3 tabular-nums">{fmt(p.qty, 3)}</td>
                        <td className="py-2 pr-3 tabular-nums">{fmt(p.price)} {p.currency}</td><td className="py-2 pr-3 tabular-nums">{fmt(p.value)}</td><td className="py-2 text-[var(--q-mut)]">{p.sector}</td></tr>
                    ))}
                    {!selected.positions.length && <tr><td colSpan={5} className="py-3 text-[var(--q-mut)]">Sin posiciones abiertas.</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="mt-2 text-xs text-[var(--q-mut)]">Exposición por sector: {Object.entries(selected.sector_exposure || {}).map(([k, v]: any) => `${k} ${fmt(v, 0)}`).join(" · ") || "—"}</div>
              <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-[var(--q-line)] pt-4">
                <Field label="Símbolo"><input className={`${inputCls} w-28`} value={sym} onChange={(e) => setSym(e.target.value.toUpperCase())} /></Field>
                <Field label="Operación">
                  <select className={inputCls} value={side} onChange={(e) => setSide(e.target.value)}><option value="buy">Comprar (simulada)</option><option value="sell">Vender (simulada)</option></select>
                </Field>
                <Field label="Cantidad"><input type="number" className={`${inputCls} w-24`} value={qty} onChange={(e) => setQty(+e.target.value)} /></Field>
                <button className={btnCls} onClick={trade}>Registrar al precio actual</button>
              </div>
              <div className="mt-3 max-h-40 overflow-auto text-xs text-[var(--q-mut)] scroll-thin">
                {selected.trades.map((t: any) => <div key={t.id}>{t.at?.slice(0, 19).replace("T", " ")} · {t.side} {t.qty} × {t.symbol} @ {fmt(t.price)}</div>)}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ---------------- ALERTS + REPORTS + SETTINGS ---------------- */
export function AlertsReports() {
  const [alerts, setAlerts] = useState<any>(null);
  const [kind, setKind] = useState("price_above");
  const [target, setTarget] = useState("AAPL");
  const [threshold, setThreshold] = useState(350);
  const [checkRes, setCheckRes] = useState<any>(null);
  const [err, setErr] = useState("");

  const [rtitle, setRtitle] = useState("Informe de investigación — NVDA");
  const [rq, setRq] = useState("¿Cómo han afectado las subidas de tipos a NVDA frente al S&P 500?");
  const [rbody, setRbody] = useState("");
  const [reports, setReports] = useState<any[]>([]);

  const refresh = async () => { try { setAlerts(await api.alerts()); setReports((await api.reports()).items || []); } catch (e: any) { setErr(e.message); } };
  useEffect(() => { refresh(); }, []);

  const createAlert = async () => {
    setErr("");
    try { await api.createAlert({ kind, target, threshold: +threshold }); await refresh(); }
    catch (e: any) { setErr(e.message); }
  };
  const runCheck = async () => {
    setErr("");
    try { const r = await api.checkAlerts(); setCheckRes(r); await refresh(); }
    catch (e: any) { setErr(e.message); }
  };
  const genReport = async () => {
    setErr("");
    try {
      const insight = await api.aiInvestigate(rq);
      const r = await api.createReport({
        title: rtitle, rtype: "Informe de investigación (Quantum AI)", question: rq,
        payload: {
          summary: insight.deterministic_summary,
          data_used: "Series Yahoo (con retraso) y FRED según evidencia de la investigación.",
          sources: [...new Set(Object.values(insight.evidence?.market || {}).map((m: any) => m.source))],
          methodology: "Pipeline Quantum AI: descarga real + estadística en backend + verificación. Ver stages en la pestaña Quantum AI.",
          results_text: insight.deterministic_summary,
          limitations: "Correlación ≠ causalidad. Datos históricos con retraso. Verificación en el Verifier Agent.",
          conclusions: "Conclusiones condicionadas a la evidencia mostrada; revisar limitaciones antes de decidir.",
        },
      });
      setRbody(r.markdown); await refresh();
    } catch (e: any) { setErr(e.message); }
  };

  return (
    <div>
      <SectionTitle title="Alert Center" sub="Alertas sobre datos reales (precio Yahoo, RSI calculado o serie FRED). Se evalúan al pulsar «Comprobar ahora» contra el dato vigente." />
      {err && <ErrorBox error={err} />}
      <Card className="mb-4 flex flex-wrap items-end gap-3 px-4 py-3">
        <Field label="Tipo">
          <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="price_above">Precio supera</option><option value="price_below">Precio por debajo de</option>
            <option value="rsi_above">RSI supera</option><option value="rsi_below">RSI por debajo de</option>
            <option value="fred_above">Serie FRED supera</option><option value="fred_below">Serie FRED por debajo de</option>
          </select>
        </Field>
        <Field label="Activo / serie FRED"><input className={inputCls} value={target} onChange={(e) => setTarget(e.target.value.toUpperCase())} /></Field>
        <Field label="Umbral"><input type="number" step="0.01" className={`${inputCls} w-28`} value={threshold} onChange={(e) => setThreshold(+e.target.value as any)} /></Field>
        <button className={btnCls} onClick={createAlert}><Bell className="mr-1 inline h-4 w-4" />Crear alerta</button>
        <button className={btnGhost} onClick={runCheck}>Comprobar ahora (datos reales)</button>
      </Card>
      {checkRes && (
        <Card className="mb-4 px-4 py-3">
          <div className="mb-2 text-sm font-semibold text-[var(--q-text)]">Última comprobación</div>
          {checkRes.results.map((r: any, i: number) => (
            <div key={i} className="border-b border-[var(--q-line2)] py-2 text-sm">
              <span className="text-[var(--q-text2)]">{r.alert.kind} {r.alert.target} vs {r.alert.threshold}</span>{" "}
              {r.error ? <span className="text-[var(--q-down)]">Error: {r.error}</span> :
                <span className={r.triggered ? "font-semibold text-amber-300" : "text-[var(--q-mut)]"}>Observado: {fmt(r.observed)} · {r.triggered ? "⚠ DISPARADA" : "sin disparar"} · {r.source}</span>}
            </div>
          ))}
          {!checkRes.results.length && <p className="text-sm text-[var(--q-mut)]">Sin alertas activas.</p>}
        </Card>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="px-4 py-3">
          <div className="mb-2 text-sm font-semibold text-[var(--q-text)]">Alertas configuradas</div>
          {(alerts?.items || []).map((a: any) => (
            <div key={a.id} className="flex justify-between border-b border-[var(--q-line2)] py-2 text-sm">
              <span className="text-[var(--q-text2)]">{a.kind} · {a.target} · {a.operator} {a.threshold}</span>
              <span className="text-xs text-[var(--q-mut)]">{a.enabled ? "activa" : "pausada"} desde {a.created?.slice(0, 10)}</span>
            </div>
          ))}
          {!alerts?.items?.length && <p className="text-sm text-[var(--q-mut)]">Ninguna alerta todavía.</p>}
          <div className="mt-3 text-xs font-semibold uppercase tracking-wider text-[var(--q-mut)]">Historial de comprobaciones</div>
          {(alerts?.hits || []).slice(0, 8).map((h: any) => (
            <div key={h.id} className="border-b border-[var(--q-line2)] py-1.5 text-xs text-[var(--q-mut)]">{h.at?.slice(0, 19).replace("T", " ")} · {h.detail}</div>
          ))}
        </Card>

        <Card className="px-4 py-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--q-text)]"><FileText className="h-4 w-4 text-[var(--q-accent)]" /> Research Reports</div>
          <p className="mb-3 text-xs text-[var(--q-mut)]">Genera un informe real ejecutando la investigación Quantum AI y exportándolo (Markdown/PDF). CSV: usa los endpoints de datos o el payload en la vista.</p>
          <div className="space-y-3">
            <Field label="Título"><input className={`${inputCls} w-full`} value={rtitle} onChange={(e) => setRtitle(e.target.value)} /></Field>
            <Field label="Pregunta"><textarea className={`${inputCls} w-full`} rows={2} value={rq} onChange={(e) => setRq(e.target.value)} /></Field>
            <button className={btnCls} onClick={genReport}>Investigar y generar informe</button>
          </div>
          {rbody && <pre className="mt-4 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-[var(--q-panel2)] p-3 font-mono text-[11px] leading-relaxed text-[var(--q-text2)] scroll-thin">{rbody}</pre>}
          <div className="mt-3 space-y-1">
            {reports.map((r: any) => (
              <div key={r.id} className="flex items-center justify-between border-b border-[var(--q-line2)] py-2 text-sm">
                <span className="text-[var(--q-text2)]">#{r.id} {r.title} <span className="text-xs text-[var(--q-mut)]">{r.created?.slice(0, 10)}</span></span>
                <span className="flex gap-2">
                  <a className="text-[var(--q-accent)] hover:underline" href={`/api/reports/${r.id}/export?format=md`}>MD</a>
                  <a className="text-[var(--q-accent)] hover:underline" href={`/api/reports/${r.id}/export?format=pdf`}>PDF</a>
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

export function SettingsView() {
  const [sources, setSources] = useState<any[]>([]);
  const [quality, setQuality] = useState<any>(null);
  const [settings, setSettings] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    Promise.allSettled([api.sources(), api.quality(), api.settings()]).then(([s, q, st]) => {
      if (s.status === "fulfilled") setSources(s.value as any);
      if (q.status === "fulfilled") setQuality(q.value);
      if (st.status === "fulfilled") setSettings(st.value);
      if (s.status === "rejected") setErr(String(s.reason));
    });
  }, []);
  return (
    <div>
      <SectionTitle title="Settings" sub="Personalización completa de tu espacio, fuentes, calidad de datos y estado de integraciones. Las claves viven solo en el backend (.env en la raíz del proyecto); aquí nunca se exponen." />
      <AppearancePanel />
      {err && <ErrorBox error={err} />}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[var(--q-line)] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--q-mut)]"><SettingsIcon className="h-4 w-4" /> Fuentes de datos</div>
          <div className="divide-y divide-[var(--q-line2)]">
            {sources.map((s: any, i: number) => (
              <div key={i} className="px-4 py-3 text-sm">
                <div className="flex justify-between"><span className="font-medium text-[var(--q-text)]">{s.name}</span><span className="text-xs text-[var(--q-mut)]">Clave: {s.key}</span></div>
                <div className="text-[var(--q-mut)]">{s.use}</div>
                <div className="text-xs text-[var(--q-up)]">{s.status}</div>
              </div>
            ))}
          </div>
        </Card>
        <div className="space-y-4">
          <Card className="px-4 py-4">
            <div className="mb-2 text-sm font-semibold text-[var(--q-text)]">Integraciones (solo estado)</div>
            {settings ? <pre className="font-mono text-xs leading-relaxed text-[var(--q-text2)]">{JSON.stringify(settings, null, 2)}</pre> : <Spinner />}
            <p className="mt-2 text-xs text-[var(--q-mut)]">Para activar IA: crea <code className="text-[var(--q-text2)]">.env</code> desde <code className="text-[var(--q-text2)]">.env.example</code> con OPENAI_API_KEY o ANTHROPIC_API_KEY y reinicia el backend. Sin clave, Quantum AI funciona en modo determinista.</p>
          </Card>
          <Card className="px-4 py-4">
            <div className="mb-2 text-sm font-semibold text-[var(--q-text)]">Calidad / trazabilidad de fetches</div>
            {quality ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Stat label="Fetches registrados" value={quality.fetch_total} />
                  <Stat label="Fallos registrados" value={quality.fetch_failures} />
                </div>
                <div className="mt-3 max-h-72 overflow-auto scroll-thin">
                  {(quality.recent || []).map((l: any, i: number) => (
                    <div key={i} className="border-b border-[var(--q-line2)] py-1.5 text-xs">
                      <span className={l.ok ? "text-[var(--q-up)]" : "text-[var(--q-down)]"}>{l.ok ? "OK" : "ERR"}</span>{" "}
                      <span className="text-[var(--q-text2)]">{l.source} · {l.target}</span>{" "}
                      <span className="text-[var(--q-mut)]">{l.at?.slice(0, 19).replace("T", " ")}</span>
                      {l.detail && <div className="text-[var(--q-mut2)]">{l.detail}</div>}
                    </div>
                  ))}
                </div>
              </>
            ) : <Spinner />}
          </Card>
        </div>
      </div>
    </div>
  );
}
