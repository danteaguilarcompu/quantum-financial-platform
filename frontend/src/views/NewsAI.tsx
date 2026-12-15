import { useEffect, useMemo, useState } from "react";
import {
  Bot, CheckCircle2, Circle, Clock3, Database, ExternalLink, FileText, FlaskConical,
  Globe2, History, Loader2, Search, Send, ShieldCheck, Sparkles,
} from "lucide-react";
import { motion } from "framer-motion";
import { api, fmt } from "../api";
import { Badge, Card, EmptyState, ErrorBox, Panel, SectionTitle, SourceNote, Spinner, btnCls, btnGhost, inputCls } from "../components/ui";

const CATS = [["bancos_centrales", "Bancos centrales"], ["economia", "Economía"], ["mercados", "Mercados"],
  ["empresas", "Empresas"], ["energia", "Energía"], ["espana", "España"]] as const;

export function NewsIntel() {
  const [cat, setCat] = useState<string>("bancos_centrales");
  const [q, setQ] = useState("");
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState(""); const [loading, setLoading] = useState(false);

  const load = async (c = cat, query = "") => {
    setErr(""); setLoading(true);
    try { setData(await api.news(c, query)); }
    catch (e: any) { setErr(e.message); setData(null); }
    finally { setLoading(false); }
  };
  useEffect(() => { load("bancos_centrales"); }, []);

  return (
    <div>
      <SectionTitle title="News Intelligence" sub="RSS reales (Fed, BCE, Google News RSS). El extracto es literal del feed; verificación en la fuente original. La fecha mostrada es la de publicación del feed." />
      <Panel title="Fuentes y categorías" sub="Elige un feed institucional o busca en Google News RSS (últimas 72 h)." className="mb-4">
        <div className="flex flex-wrap items-end gap-2 px-4 py-3">
          {CATS.map(([k, l]) => (
            <button key={k} className={cat === k && !q ? btnCls : btnGhost}
              onClick={() => { setCat(k); setQ(""); load(k); }}>{l}</button>
          ))}
          <div className="ml-auto flex gap-2">
            <input className={`${inputCls} w-64`} placeholder="Buscar noticia…" value={q}
              onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load(cat, q)} />
            <button className={btnGhost} onClick={() => load(cat, q)}><Search className="mr-1 inline h-4 w-4" />Buscar</button>
          </div>
        </div>
      </Panel>
      {loading && <Spinner text="Descargando feeds RSS…" />}
      {err && <ErrorBox error={err} />}
      {data && (
        <>
          <SourceNote source={data.source} fetchedAt={data.fetched_at} warning={data.warning_publication} />
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {(data.items || []).map((n: any, i: number) => (
              <motion.a key={i} href={n.link} target="_blank" rel="noreferrer"
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04, duration: 0.2 }}
                className="group rounded-[var(--q-radius)] border border-[var(--q-line)] bg-[var(--q-panel)] px-4 py-3.5 shadow-sm transition hover:border-[var(--q-accent)] hover:shadow-[0_10px_24px_-16px_var(--q-accent)]">
                <div className="flex items-start justify-between gap-3">
                  <span className="font-medium leading-snug text-[var(--q-text)] group-hover:text-[var(--q-accent)]">{n.title}</span>
                  <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-[var(--q-mut)] transition group-hover:text-[var(--q-accent)]" />
                </div>
                {n.extract && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--q-mut)]">{n.extract}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[var(--q-mut)]">
                  <Badge tone="accent">{n.source_domain}</Badge>
                  <span>{n.published}</span>
                  {n.mentions_tickers?.length > 0 && <Badge>Tickers: {n.mentions_tickers.join(", ")}</Badge>}
                  {n.mentions_countries?.length > 0 && <span>Países: {n.mentions_countries.join(", ")}</span>}
                </div>
                <div className="mt-1.5 text-[11px] italic text-[var(--q-mut2)]">{n.note} (publicación ≠ fecha verificada del acontecimiento).</div>
              </motion.a>
            ))}
          </div>
          {!data.items?.length && <EmptyState title="Sin noticias en este feed" text="Ningún elemento devuelto por la fuente en este momento. Prueba otra categoría o una búsqueda." />}
        </>
      )}
    </div>
  );
}

/* ================= QUANTUM AI ================= */
const AGENTS = [
  { key: "research_agent", name: "Research", desc: "Planifica y localiza fuentes", icon: Search },
  { key: "data_analyst", name: "Data Analyst", desc: "Descarga series reales con trazabilidad", icon: Database },
  { key: "quant_agent", name: "Quant", desc: "Calcula estadística en backend", icon: FlaskConical },
  { key: "economist_agent", name: "Economist", desc: "Contexto macro (FRED/Banco Mundial)", icon: Globe2 },
  { key: "verifier_agent", name: "Verifier", desc: "Comprueba fechas, muestras y huecos", icon: ShieldCheck },
  { key: "report_agent", name: "Report", desc: "Redacta sobre la evidencia verificada", icon: FileText },
] as const;

const STAGE_LABELS: Record<string, string> = {
  research_agent: "Research Agent — plan", data_analyst: "Data Analyst — datos reales", quant_agent: "Quant Agent — estadística",
  economist_agent: "Economist Agent — macro", verifier_agent: "Verifier Agent — comprobación", report_agent: "Report Agent — síntesis",
};

const SUGGESTIONS = [
  "¿Cómo han afectado las subidas de tipos a NVDA frente al S&P 500?",
  "Compara AAPL y MSFT: rentabilidad, volatilidad y correlación",
  "Analiza SAN.MC: ¿cómo se ha comportado frente al mercado?",
];

const HIST_KEY = "quantum-ai-history-v1";
type HistItem = { q: string; at: string; headline: string };

function loadHist(): HistItem[] {
  try { return JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch { return []; }
}

export function QuantumAI() {
  const [q, setQ] = useState(SUGGESTIONS[0]);
  const [res, setRes] = useState<any>(null);
  const [lastQ, setLastQ] = useState("");
  const [err, setErr] = useState(""); const [loading, setLoading] = useState(false);
  const [health, setHealth] = useState<any>(null);
  const [hist, setHist] = useState<HistItem[]>(loadHist);

  useEffect(() => { api.health().then(setHealth).catch(() => {}); }, []);

  const sources = useMemo(() => {
    if (!res) return [];
    const s = new Set<string>();
    Object.values(res.evidence?.market || {}).forEach((m: any) => m.source && s.add(m.source));
    if (res.evidence?.macro?.fedfunds_recent?.source) s.add(res.evidence.macro.fedfunds_recent.source);
    s.add("Cálculos: backend Python (pandas/NumPy/SciPy)");
    if (res.stages?.report_agent?.llm_used) s.add(`Redacción LLM: ${health?.llm?.provider || "configurado"}`);
    return [...s];
  }, [res, health]);

  const agentStatus = (key: string): { label: string; tone: "mut" | "up" | "accent" } => {
    if (loading) return { label: "Trabajando…", tone: "accent" };
    if (res) return res.stages?.[key] ? { label: "Completado", tone: "up" } : { label: "Sin actividad", tone: "mut" };
    return { label: "En espera", tone: "mut" };
  };

  const run = async (question = q) => {
    if (!question.trim()) return;
    setErr(""); setLoading(true); setRes(null); setLastQ(question);
    try {
      const r = await api.aiInvestigate(question);
      setRes(r);
      const item: HistItem = {
        q: question, at: new Date().toISOString(),
        headline: (r.deterministic_summary || "").split("\n").find((l: string) => l.startsWith("-"))?.slice(0, 110) || "",
      };
      const next = [item, ...loadHist().filter((h) => h.q !== question)].slice(0, 10);
      localStorage.setItem(HIST_KEY, JSON.stringify(next));
      setHist(next);
    } catch (e: any) { setErr(e.message); }
    finally { setLoading(false); }
  };

  const plan: string[] = res?.stages?.research_agent?.plan || [];

  return (
    <div>
      <SectionTitle title="Quantum AI" sub="Centro de investigación asistida: los agentes ejecutan herramientas reales (descarga + cálculo en backend) y el Verifier comprueba el resultado antes de redactar. Sin LLM usa síntesis determinista; con LLM, este solo redacta sobre la evidencia."
        right={<Badge tone={health?.llm?.configured ? "accent" : "mut"}>
          {health?.llm?.configured ? `LLM: ${health.llm.provider} · ${health.llm.model}` : "Modo determinista (sin LLM)"}
        </Badge>} />

      <div className="grid items-start gap-4 xl:grid-cols-3">
        {/* Columna de conversación */}
        <div className="space-y-4 xl:col-span-2">
          <Card className="px-4 py-4">
            {lastQ && (
              <div className="mb-4 flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[color-mix(in_srgb,var(--q-accent)_20%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--q-text)]">
                  {lastQ}
                </div>
              </div>
            )}
            {loading && (
              <div className="space-y-3 py-2">
                <div className="flex items-center gap-2 text-sm text-[var(--q-text2)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--q-accent)]" />
                  Los agentes están ejecutando herramientas reales (descarga de datos + cálculo estadístico)…
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--q-line2)]">
                  <div className="h-full w-1/3 animate-pulse rounded-full bg-gradient-to-r from-[var(--q-accent)] to-[var(--q-accent2)]" />
                </div>
                <p className="text-xs text-[var(--q-mut)]">El backend trabaja en una única llamada verificable: el progreso por agente no se inventa; verás el estado final de cada etapa al completar.</p>
              </div>
            )}
            {err && <ErrorBox error={err} />}
            {res && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="flex gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--q-radius-sm)] bg-gradient-to-br from-[var(--q-accent)] to-[var(--q-accent2)]">
                  <Bot className="h-5 w-5 text-white" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--q-text)]">Informe de investigación</span>
                    <Badge tone="up"><ShieldCheck className="h-3 w-3" /> Verificado</Badge>
                    <span className="text-[11px] text-[var(--q-mut)]">{res.generated_at?.replace("T", " ").slice(0, 19)} UTC</span>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--q-text2)]">{res.deterministic_summary}</pre>
                  {res.llm_synthesis && (
                    <>
                      <div className="mb-1.5 mt-4 flex items-center gap-2 text-sm font-semibold text-[var(--q-text)]">
                        <Sparkles className="h-4 w-4 text-[var(--q-accent)]" /> Redacción LLM sobre la evidencia
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--q-text2)]">{res.llm_synthesis}</pre>
                    </>
                  )}
                  <p className="mt-3 border-t border-[var(--q-line)] pt-2 text-xs text-amber-400">{res.disclaimer}</p>
                </div>
              </motion.div>
            )}
            {!res && !loading && !err && (
              <EmptyState title="Sin investigación todavía" text="Formula una pregunta con un activo o tema concreto (ej.: «NVDA», «tipos de interés», «SAN.MC») y pulsa Investigar. Verás datos reales, correlaciones calculadas y limitaciones." />
            )}
            <div className="mt-4 border-t border-[var(--q-line)] pt-4">
              <div className="mb-2 flex flex-wrap gap-1.5">
                {SUGGESTIONS.map((s) => (
                  <button key={s} onClick={() => setQ(s)} className="rounded-full border border-[var(--q-line)] bg-[var(--q-panel2)] px-3 py-1 text-xs text-[var(--q-text2)] transition hover:border-[var(--q-accent)] hover:text-[var(--q-text)] active:scale-[0.97]">{s}</button>
                ))}
              </div>
              <div className="flex items-end gap-2">
                <textarea className={`${inputCls} min-h-11 flex-1 resize-none`} rows={2} value={q} onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) run(); }}
                  placeholder="Pregunta de investigación… (Ctrl+Enter para ejecutar)" />
                <button className={btnCls} onClick={() => run()} disabled={loading || !q.trim()}>
                  <Send className="mr-1.5 inline h-4 w-4" />{loading ? "Investigando…" : "Investigar"}
                </button>
              </div>
            </div>
          </Card>

          {res && (
            <div className="grid gap-4 md:grid-cols-2">
              {Object.entries(res.stages || {}).map(([k, v]: any, i: number) => (
                <motion.div key={k} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, duration: 0.2 }}>
                  <Panel title={STAGE_LABELS[k] || k} className="h-full">
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words px-4 py-3 font-mono text-[11px] leading-relaxed text-[var(--q-text2)] scroll-thin">
                      {JSON.stringify(v, null, 1)?.slice(0, 5000)}
                    </pre>
                  </Panel>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* Rail lateral */}
        <div className="space-y-4">
          <Panel title="Agentes especializados" sub="Estado real derivado de la última ejecución del backend.">
            <div className="space-y-2 px-4 py-3">
              {AGENTS.map((a) => {
                const Icon = a.icon; const st = agentStatus(a.key);
                return (
                  <div key={a.key} className="flex items-center gap-3 rounded-[var(--q-radius-sm)] border border-[var(--q-line2)] bg-[var(--q-panel2)] px-3 py-2.5">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--q-radius-sm)] ${st.tone === "up" ? "bg-[color-mix(in_srgb,var(--q-up)_16%,transparent)] text-[var(--q-up)]" : "bg-[var(--q-panel)] text-[var(--q-mut)]"}`}>
                      {loading ? <Loader2 className="h-4 w-4 animate-spin text-[var(--q-accent)]" /> : <Icon className="h-4 w-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-[var(--q-text)]">{a.name}</span>
                      <span className="block truncate text-[11px] text-[var(--q-mut)]">{a.desc}</span>
                    </span>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </div>
                );
              })}
            </div>
          </Panel>

          <Panel title="Plan de investigación" sub="Checklist del Research Agent tras la última ejecución.">
            <div className="space-y-2 px-4 py-3">
              {(plan.length ? plan : ["Esperando la primera investigación…"]).map((step, i) => (
                <div key={i} className="flex items-start gap-2 text-sm">
                  {res ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--q-up)]" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--q-mut2)]" />}
                  <span className={res ? "text-[var(--q-text2)]" : "text-[var(--q-mut)]"}>{step}</span>
                </div>
              ))}
              {res?.stages?.verifier_agent?.warnings?.length > 0 && (
                <p className="pt-1 text-xs text-amber-400">Verifier: {res.stages.verifier_agent.warnings.join(" · ")}</p>
              )}
            </div>
          </Panel>

          <Panel title="Fuentes consultadas" sub="Procedencia registrada por el pipeline.">
            <div className="space-y-1.5 px-4 py-3">
              {sources.length ? sources.map((s, i) => (
                <div key={i} className="flex items-center gap-2 text-sm text-[var(--q-text2)]">
                  <Database className="h-3.5 w-3.5 shrink-0 text-[var(--q-accent)]" /><span className="truncate">{s}</span>
                </div>
              )) : <p className="text-sm text-[var(--q-mut)]">Aún no hay fuentes: ejecuta una investigación.</p>}
              {res?.evidence?.correlation_vs_sp500?.n && (
                <p className="pt-1 text-xs text-[var(--q-mut)]">Correlación calculada con {fmt(res.evidence.correlation_vs_sp500.n, 0)} observaciones comunes.</p>
              )}
            </div>
          </Panel>

          <Panel title="Historial" sub="Guardado local en este navegador." right={<History className="h-4 w-4 text-[var(--q-mut)]" />}>
            <div className="space-y-2 px-4 py-3">
              {hist.length ? hist.map((h, i) => (
                <button key={i} onClick={() => { setQ(h.q); run(h.q); }}
                  className="block w-full rounded-[var(--q-radius-sm)] border border-[var(--q-line2)] bg-[var(--q-panel2)] px-3 py-2 text-left transition hover:border-[var(--q-accent)] active:scale-[0.99]">
                  <span className="flex items-center gap-1.5 text-[11px] text-[var(--q-mut)]"><Clock3 className="h-3 w-3" />{h.at.slice(0, 16).replace("T", " ")}</span>
                  <span className="mt-0.5 line-clamp-2 block text-sm text-[var(--q-text)]">{h.q}</span>
                  {h.headline && <span className="mt-0.5 line-clamp-1 block text-xs text-[var(--q-mut)]">{h.headline}</span>}
                </button>
              )) : <p className="text-sm text-[var(--q-mut)]">Sin investigaciones anteriores.</p>}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
