import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Bot, Newspaper, RefreshCw, Sparkles, Star } from "lucide-react";
import { motion } from "framer-motion";
import { api, fmt, pctColor } from "../api";
import { AreaLine } from "../components/Charts";
import { Badge, Card, ErrorBox, Panel, SectionTitle, SkeletonCard, btnCls, btnGhost } from "../components/ui";
import { usePrefs } from "../prefs";

export default function Overview({ goMarket, onOpenAI }: { goMarket: (s: string) => void; onOpenAI?: () => void }) {
  const prefs = usePrefs();
  const [data, setData] = useState<any>(null);
  const [macro, setMacro] = useState<any[]>([]);
  const [news, setNews] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [hero, setHero] = useState<any[]>([]);

  const load = async () => {
    setLoading(true); setErr("");
    try {
      const [ov, mc, nw, hr] = await Promise.allSettled([
        api.overview(), api.macroLatest("US,ES,CN,JP,DE"), api.news("economia"), api.market("^GSPC", "6mo", "1d"),
      ]);
      if (ov.status === "fulfilled") setData(ov.value); else setErr(String(ov.reason));
      if (mc.status === "fulfilled") setMacro(mc.value.items || []);
      if (nw.status === "fulfilled") setNews((nw.value.items || []).slice(0, 6));
      if (hr.status === "fulfilled" && hr.value?.candles) {
        setHero(hr.value.dates.map((d: string, i: number) => ({ date: d, close: hr.value.candles[i]?.close })));
      }
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const byCat = (cat: string) => (data?.items || []).filter((i: any) => i.category === cat);
  const hour = new Date().getHours();
  const greeting = `${hour < 7 ? "Buenas noches" : hour < 13 ? "Buenos días" : hour < 21 ? "Buenas tardes" : "Buenas noches"}${prefs.displayName ? `, ${prefs.displayName}` : ""}`;
  const watchItems = prefs.watchlist.map((s) => (data?.items || []).find((i: any) => i.symbol === s) || { symbol: s, label: s });

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <SectionTitle title={prefs.displayName ? greeting : "Overview"} sub="Centro de operaciones. Cada valor muestra fecha y fuente; los precios de mercado llegan con retraso (Yahoo). Personaliza widgets y watchlist en Ajustes → Apariencia." />
        <button className={btnGhost} onClick={load}><RefreshCw className="mr-2 inline h-4 w-4" />Actualizar</button>
      </div>
      {loading && !data && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <SkeletonCard lines={4} /><SkeletonCard lines={4} /><SkeletonCard lines={4} /><SkeletonCard lines={4} />
        </div>
      )}
      {err && <ErrorBox error={err} />}
      {data && !loading && (
        <>
          <div className="mb-4 grid gap-4 xl:grid-cols-5">
            <Panel className="xl:col-span-3" title="S&P 500 — últimos 6 meses" sub="Cierre diario (Yahoo, con retraso). Pulsa un activo abajo para su ficha completa."
              right={(() => { const g = (data.items || []).find((i: any) => i.symbol === "^GSPC"); return g ? (
                <div className="flex items-center gap-2">
                  <span className="text-xl font-semibold tabular-nums text-[var(--q-text)]">{fmt(g.price)}</span>
                  <Badge tone={g.change_1d_pct >= 0 ? "up" : "down"}>{fmt(g.change_1d_pct)}% · 1s</Badge>
                </div>) : null; })()}>
              <div className="px-2 pb-2 pt-3">
                {hero.length ? <AreaLine data={hero} dataKey="close" name="S&P 500" height={220} /> :
                  <p className="py-10 text-center text-sm text-[var(--q-mut)]">Gráfico no disponible en este momento (ver fuente en Markets).</p>}
              </div>
            </Panel>
            <Card className="relative overflow-hidden xl:col-span-2">
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[color-mix(in_srgb,var(--q-accent)_18%,transparent)] via-transparent to-[color-mix(in_srgb,var(--q-accent2)_14%,transparent)]" />
              <div className="relative flex h-full flex-col px-5 py-5">
                <div className="mb-3 flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[var(--q-radius-sm)] bg-gradient-to-br from-[var(--q-accent)] to-[var(--q-accent2)]">
                    <Bot className="h-5 w-5 text-white" />
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-[var(--q-text)]">Quantum AI</div>
                    <div className="text-xs text-[var(--q-mut)]">Centro de investigación</div>
                  </div>
                  <Sparkles className="ml-auto h-4 w-4 text-[var(--q-accent)]" />
                </div>
                <p className="text-sm leading-relaxed text-[var(--q-text2)]">
                  Pregunta algo como <em>«¿cómo han afectado las subidas de tipos a NVDA frente al S&P 500?»</em> y obtén datos reales, estadística calculada en backend y un informe con fuentes. Funciona también sin LLM configurado.
                </p>
                <div className="mt-auto pt-4">
                  <button className={btnCls} onClick={onOpenAI}>Abrir Quantum AI</button>
                </div>
              </div>
            </Card>
          </div>

          {prefs.dashWatchlist && prefs.watchlist.length > 0 && (
            <div className="mb-4 flex gap-2 overflow-x-auto pb-1 scroll-thin">
              {watchItems.map((i: any) => (
                <button key={i.symbol} onClick={() => goMarket(i.symbol)}
                  className="shrink-0 rounded-[var(--q-radius-sm)] border border-[var(--q-line)] bg-[var(--q-panel)] px-3.5 py-2 text-left shadow-sm transition hover:border-[var(--q-accent)]">
                  <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--q-mut)]">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />{i.symbol}
                  </span>
                  <span className="mt-0.5 block text-sm font-semibold tabular-nums text-[var(--q-text)]">
                    {i.price !== undefined ? fmt(i.price, Math.abs(i.price) < 10 ? 4 : 2) : "—"}
                    {i.change_1d_pct !== undefined && <span className={`ml-2 text-xs font-medium ${pctColor(i.change_1d_pct)}`}>{fmt(i.change_1d_pct)}%</span>}
                  </span>
                  <span className="block max-w-36 truncate text-[11px] text-[var(--q-mut)]">{i.label}{i.date ? ` · ${i.date}` : ""}</span>
                </button>
              ))}
            </div>
          )}
          {prefs.dashMarkets && (
          <>
          <div className="grid gap-4 xl:grid-cols-2">
            {["Índice", "Divisa", "Materia prima", "Cripto"].map((cat) => (
              <Card key={cat} className="overflow-hidden">
                <div className="border-b border-[var(--q-line)] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--q-mut)]">{cat}</div>
                <div className="divide-y divide-[var(--q-line2)]">
                  {byCat(cat).map((i: any) => (
                    <button key={i.symbol} onClick={() => goMarket(i.symbol)}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-left transition hover:bg-[var(--q-panel2)]">
                      <span>
                        <span className="font-medium text-[var(--q-text)]">{i.label}</span>{" "}
                        <span className="text-xs text-[var(--q-mut)]">{i.symbol}</span>
                        {i.error && <span className="ml-2 text-xs text-[var(--q-down)]">sin datos</span>}
                      </span>
                      {i.price !== undefined ? (
                        <span className="text-right">
                          <span className="tabular-nums text-[var(--q-text)]">{fmt(i.price, Math.abs(i.price) < 10 ? 4 : 2)}</span>{" "}
                          <span className={`inline-flex items-center text-sm tabular-nums ${pctColor(i.change_1d_pct)}`}>
                            {i.change_1d_pct >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                            {fmt(i.change_1d_pct)}%
                          </span>
                          <span className="block text-[11px] text-[var(--q-mut)]">1m {fmt(i.change_1m_pct)}% · 3m {fmt(i.change_3m_pct)}% · {i.date}</span>
                          <span className="ml-auto mt-1 block h-1 w-28 overflow-hidden rounded-full bg-[var(--q-line2)]" title="Variación 1 sesión (escala ±3%)">
                            <span className={`block h-full rounded-full ${i.change_1d_pct >= 0 ? "bg-[var(--q-up)]" : "bg-[var(--q-down)]"}`}
                              style={{ width: `${Math.min(Math.abs(i.change_1d_pct || 0) / 3 * 100, 100)}%` }} />
                          </span>
                        </span>
                      ) : <span className="max-w-[45%] truncate text-xs text-[var(--q-down)]" title={i.error}>{i.error}</span>}
                    </button>
                  ))}
                </div>
              </Card>
            ))}
          </div>
          <p className="mt-2 text-xs text-[var(--q-mut)]">{data.source} · {data.note}</p>
          </>
          )}

          {(prefs.dashMacro || prefs.dashNews) && (
          <div className="mt-6 grid gap-4 xl:grid-cols-5">
            {prefs.dashMacro && (
            <Card className={`overflow-hidden ${prefs.dashNews ? "xl:col-span-3" : "xl:col-span-5"}`}>
              <div className="border-b border-[var(--q-line)] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--q-mut)]">
                Economía (World Bank, último dato anual)
              </div>
              <div className="max-h-80 divide-y divide-[var(--q-line2)] overflow-auto scroll-thin">
                {macro.filter((m: any) => ["NY.GDP.MKTP.KD.ZG", "FP.CPI.TOTL.ZG", "SL.UEM.TOTL.ZS"].includes(m.indicator)).map((m: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between px-4 py-2 text-sm">
                    <span className="text-[var(--q-text2)]">{m.country_name || m.country} <span className="text-[var(--q-mut)]">· {m.label}</span></span>
                    <span className="tabular-nums text-[var(--q-text)]">{fmt(m.value)} <span className="text-xs text-[var(--q-mut)]">{m.unit} ({m.date})</span></span>
                  </div>
                ))}
                {!macro.length && <div className="px-4 py-3 text-sm text-[var(--q-mut)]">Sin datos macro en este momento.</div>}
              </div>
            </Card>
            )}
            {prefs.dashNews && (
            <Card className={`overflow-hidden ${prefs.dashMacro ? "xl:col-span-2" : "xl:col-span-5"}`}>
              <div className="flex items-center gap-2 border-b border-[var(--q-line)] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--q-mut)]">
                <Newspaper className="h-4 w-4" /> Titulares (RSS)
              </div>
              <div className="max-h-80 divide-y divide-[var(--q-line2)] overflow-auto scroll-thin">
                {news.map((n: any, idx: number) => (
                  <a key={idx} href={n.link} target="_blank" rel="noreferrer" className="block px-4 py-2.5 hover:bg-[var(--q-panel2)]">
                    <div className="line-clamp-2 text-sm text-[var(--q-text2)]">{n.title}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--q-mut)]">{n.published} · {n.source_domain}</div>
                  </a>
                ))}
                {!news.length && <div className="px-4 py-3 text-sm text-[var(--q-mut)]">Sin titulares disponibles.</div>}
              </div>
            </Card>
            )}
          </div>
          )}
        </>
      )}
    </div>
  );
}
