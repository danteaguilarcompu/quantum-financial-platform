import { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  Atom, LineChart, Building2, Globe2, FlaskConical, History, SlidersHorizontal,
  Newspaper, Bot, Briefcase, Bell, FileText, Settings, ChevronsLeft, ChevronsRight,
  Palette, Search, Star,
} from "lucide-react";
import Overview from "./views/Overview";
import Markets from "./views/Markets";
import Companies from "./views/Companies";
import Macro from "./views/Macro";
import QuantLab from "./views/QuantLab";
import { Backtesting, ScenarioLab } from "./views/BacktestScenario";
import { NewsIntel, QuantumAI } from "./views/NewsAI";
import { PortfolioSim, AlertsReports, SettingsView } from "./views/Extras";
import { getPrefs, setPrefs, usePrefs } from "./prefs";
import ShaderBG from "./components/ShaderBG";

type ViewKey = "overview" | "markets" | "companies" | "macro" | "quant" | "backtest" | "scenario" | "news" | "ai" | "portfolio" | "reports" | "settings";

const NAV: { key: ViewKey; label: string; icon: any; group: string }[] = [
  { key: "overview", label: "Overview", icon: LineChart, group: "Centro" },
  { key: "markets", label: "Markets", icon: LineChart, group: "Inteligencia" },
  { key: "companies", label: "Companies", icon: Building2, group: "Inteligencia" },
  { key: "macro", label: "Macro Economy", icon: Globe2, group: "Inteligencia" },
  { key: "quant", label: "Quant Lab", icon: FlaskConical, group: "Laboratorio" },
  { key: "backtest", label: "Backtesting", icon: History, group: "Laboratorio" },
  { key: "scenario", label: "Scenario Lab", icon: SlidersHorizontal, group: "Laboratorio" },
  { key: "news", label: "News Intelligence", icon: Newspaper, group: "Inteligencia" },
  { key: "ai", label: "Quantum AI", icon: Bot, group: "IA" },
  { key: "portfolio", label: "Portfolio Simulator", icon: Briefcase, group: "Simulación" },
  { key: "reports", label: "Alerts & Reports", icon: Bell, group: "Simulación" },
  { key: "settings", label: "Settings", icon: Settings, group: "Sistema" },
];

const WIDTHS = { fluid: "max-w-none", wide: "max-w-[1500px]", narrow: "max-w-[1180px]" } as const;

/** Fondo por capas de QUANTUM (ver index.css): resplandores + grano + viñeta. */
const PARTICLES = (() => {
  let seed = 42;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  return Array.from({ length: 26 }, () => ({
    left: `${(rnd() * 100).toFixed(1)}%`, top: `${(rnd() * 100).toFixed(1)}%`,
    size: 2 + rnd() * 2.5, delay: (rnd() * 4).toFixed(1), dur: (3 + rnd() * 3.5).toFixed(1),
    violet: rnd() > 0.6,
  }));
})();

const BG_MODES: Record<string, number> = { aurora: 0, mesh: 1, grid: 2, minimal: 3 };

function BackgroundFX({ enabled, style, intensity, themeKey, reduceMotion }: {
  enabled: boolean; style: string; intensity: number; themeKey: string; reduceMotion: boolean;
}) {
  if (!enabled) return null;
  const particles = style === "aurora" || style === "mesh";
  return (
    <div className="q-bgfx" data-style={style} aria-hidden="true">
      <ShaderBG mode={BG_MODES[style] ?? 0} intensity={intensity} themeKey={themeKey} reduceMotion={reduceMotion} />
      <span className="q-blob q-blob-a" />
      <span className="q-blob q-blob-b" />
      {/* La rejilla/horizonte los dibuja el shader WebGL; sin WebGL se ven las capas CSS inferiores */}
      {particles && PARTICLES.map((pt, i) => (
        <span key={i} className="q-particle" style={{
          left: pt.left, top: pt.top, width: pt.size, height: pt.size,
          background: pt.violet ? "var(--q-accent2)" : "var(--q-accent)",
          animationDelay: `${pt.delay}s`, animationDuration: `${pt.dur}s`,
        }} />
      ))}
      <span className="q-beam" />
      <span className="q-noise" />
    </div>
  );
}

export default function App() {
  const prefs = usePrefs();
  const [backendOk, setBackendOk] = useState<boolean | null>(null);
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try { const r = await fetch("/api/health"); if (alive) setBackendOk(r.ok); }
      catch { if (alive) setBackendOk(false); }
    };
    poll();
    const id = setInterval(poll, 30000);
    const cid = setInterval(() => setClock(new Date()), 20000);
    return () => { alive = false; clearInterval(id); clearInterval(cid); };
  }, []);
  const [view, setView] = useState<ViewKey>("overview");
  const [marketSymbol, setMarketSymbol] = useState<string | undefined>(undefined);
  const [jump, setJump] = useState("");
  const groups = ["Centro", "Inteligencia", "Laboratorio", "IA", "Simulación", "Sistema"];
  const collapsed = prefs.sidebarCollapsed;
  const initials = (prefs.displayName || prefs.workspaceName || "Q")
    .split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const currentLabel = NAV.find((n) => n.key === view)?.label || "QUANTUM";

  const goMarket = (s: string) => { setMarketSymbol(s); setView("markets"); };
  const toggleWatch = (s: string) => {
    const sym = s.trim().toUpperCase();
    if (!sym) return;
    const has = prefs.watchlist.includes(sym);
    setPrefs({ watchlist: has ? prefs.watchlist.filter((w) => w !== sym) : [...prefs.watchlist, sym] });
  };
  const watched = jump.trim() && prefs.watchlist.includes(jump.trim().toUpperCase());

  return (
    <MotionConfig reducedMotion={prefs.reduceMotion ? "always" : "user"}>
    <div className="relative flex h-screen overflow-hidden bg-[var(--q-bg)]" data-bgfx={String(prefs.bgFx)}>
      <BackgroundFX enabled={prefs.bgFx} style={prefs.bgStyle} intensity={prefs.bgIntensity}
        themeKey={`${prefs.themeId}|${prefs.customAccent}`} reduceMotion={prefs.reduceMotion} />
      <aside className={`relative z-10 hidden shrink-0 flex-col border-r border-[var(--q-line)] bg-[var(--q-sidebar)]/60 backdrop-blur-xl transition-all duration-200 md:flex ${collapsed ? "w-[68px]" : "w-60"}`}>
        <div className={`flex items-center gap-2.5 ${collapsed ? "justify-center px-2 py-5" : "px-5 py-5"}`}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--q-radius-sm)] bg-gradient-to-br from-[var(--q-accent)] to-[var(--q-accent2)] shadow-[0_6px_18px_-6px_var(--q-accent)]">
            <Atom className="h-5 w-5 text-white" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="truncate text-base font-bold tracking-[0.14em] text-[var(--q-text)]">{prefs.workspaceName || "QUANTUM"}</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--q-mut)]">Financial Intelligence Lab</div>
            </div>
          )}
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4 scroll-thin">
          {groups.map((g) => (
            <div key={g} className="mb-4">
              {!collapsed && <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--q-mut2)]">{g}</div>}
              {NAV.filter((n) => n.group === g).map((n) => {
                const Icon = n.icon;
                const active = view === n.key;
                return (
                  <button key={n.key} onClick={() => setView(n.key)} title={collapsed ? n.label : undefined}
                    className={`flex w-full items-center gap-2.5 rounded-[var(--q-radius-sm)] px-3 py-[var(--q-navpy)] text-sm transition ${
                      collapsed ? "justify-center" : ""
                    } ${active
                      ? "bg-[color-mix(in_srgb,var(--q-accent)_16%,transparent)] font-medium text-[var(--q-text)] shadow-[inset_2px_0_0_var(--q-accent)]"
                      : "text-[var(--q-text2)] hover:bg-[var(--q-panel2)] hover:text-[var(--q-text)]"}`}>
                    <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[var(--q-accent)]" : "text-[var(--q-mut)]"}`} />
                    {!collapsed && <span className="truncate">{n.label}</span>}
                    {!collapsed && n.key === "reports" && <FileText className="ml-auto h-3.5 w-3.5 text-[var(--q-mut2)]" />}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <div className={`border-t border-[var(--q-line)] ${collapsed ? "px-2 py-3 text-center" : "px-5 py-3 text-[11px] leading-relaxed text-[var(--q-mut2)]"}`}>
          {collapsed ? (
            <button onClick={() => setPrefs({ sidebarCollapsed: false })} title="Expandir menú"
              className="rounded-[var(--q-radius-sm)] p-1.5 text-[var(--q-mut)] hover:bg-[var(--q-panel2)] hover:text-[var(--q-text)]"><ChevronsRight className="mx-auto h-4 w-4" /></button>
          ) : (
            <div className="flex items-end justify-between gap-2">
              <span>
                <span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium">
                  <span className={`h-1.5 w-1.5 rounded-full ${backendOk === null ? "bg-[var(--q-mut2)]" : backendOk ? "bg-[var(--q-up)] shadow-[0_0_6px_var(--q-up)]" : "bg-[var(--q-down)]"}`} />
                  <span className={backendOk ? "text-[var(--q-up)]" : "text-[var(--q-down)]"}>
                    {backendOk === null ? "Comprobando backend…" : backendOk ? "Backend conectado" : "Backend no disponible"}
                  </span>
                </span>
                Datos reales con retraso según fuente. Correlación ≠ causalidad.
              </span>
              <button onClick={() => setPrefs({ sidebarCollapsed: true })} title="Contraer menú"
                className="shrink-0 rounded-[var(--q-radius-sm)] p-1 text-[var(--q-mut)] hover:bg-[var(--q-panel2)] hover:text-[var(--q-text)]"><ChevronsLeft className="h-4 w-4" /></button>
            </div>
          )}
        </div>
      </aside>

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-[var(--q-line)] bg-[var(--q-sidebar)]/55 px-5 py-2.5 backdrop-blur-xl">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[var(--q-text)]">{currentLabel}</div>
            <div className="truncate text-[11px] text-[var(--q-mut)]">{prefs.workspaceName} · {prefs.displayName ? `Hola, ${prefs.displayName}` : "laboratorio personal"}</div>
          </div>
          <div className="ml-auto hidden text-right lg:block">
            <div className="text-sm font-semibold tabular-nums text-[var(--q-text)]">
              {clock.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
            </div>
            <div className="text-[11px] capitalize text-[var(--q-mut)]">
              {clock.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" })}
            </div>
          </div>
          <div className="flex items-center gap-2 lg:ml-0 ml-auto">
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--q-mut2)]" />
              <input value={jump} onChange={(e) => setJump(e.target.value.toUpperCase())}
                onKeyDown={(e) => { if (e.key === "Enter" && jump.trim()) { goMarket(jump.trim()); setJump(""); } }}
                placeholder="Ir a símbolo… (Enter)"
                className="w-52 rounded-[var(--q-radius-sm)] border border-[var(--q-line)] bg-[var(--q-panel2)] py-1.5 pl-8 pr-8 text-sm text-[var(--q-text)] placeholder:text-[var(--q-mut2)]" />
              {jump.trim() && (
                <button onClick={() => toggleWatch(jump)} title={watched ? "Quitar de mi watchlist" : "Añadir a mi watchlist"}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2">
                  <Star className={`h-4 w-4 ${watched ? "fill-amber-400 text-amber-400" : "text-[var(--q-mut)] hover:text-amber-300"}`} />
                </button>
              )}
            </div>
            <button onClick={() => setView("settings")} title="Personalización y apariencia"
              className="flex items-center gap-1.5 rounded-[var(--q-radius-sm)] border border-[var(--q-line)] bg-[var(--q-panel2)] px-3 py-1.5 text-sm text-[var(--q-text2)] transition hover:border-[var(--q-accent)] hover:text-[var(--q-text)]">
              <Palette className="h-4 w-4 text-[var(--q-accent)]" /><span className="hidden sm:inline">Apariencia</span>
            </button>
            <button onClick={() => setView("settings")} title="Mi espacio"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[var(--q-accent)] to-[var(--q-accent2)] text-xs font-bold text-white shadow-sm">
              {initials}
            </button>
          </div>
        </header>

        <nav className="flex gap-1.5 overflow-x-auto border-b border-[var(--q-line)] bg-[var(--q-sidebar)]/70 px-4 py-2 scroll-thin md:hidden">
          {NAV.map((n) => {
            const Icon = n.icon;
            return (
              <button key={n.key} onClick={() => setView(n.key)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition active:scale-[0.97] ${
                  view === n.key
                    ? "border-[var(--q-accent)] bg-[color-mix(in_srgb,var(--q-accent)_16%,transparent)] font-medium text-[var(--q-text)]"
                    : "border-[var(--q-line)] bg-[var(--q-panel2)] text-[var(--q-text2)]"}`}>
                <Icon className={`h-3.5 w-3.5 ${view === n.key ? "text-[var(--q-accent)]" : "text-[var(--q-mut)]"}`} />
                {n.label}
              </button>
            );
          })}
        </nav>

        <main className="flex-1 overflow-y-auto scroll-thin">
          <div className={`mx-auto ${WIDTHS[prefs.contentWidth]} px-5 py-6`}>
            <AnimatePresence mode="wait">
              <motion.div key={view} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18, ease: "easeOut" }}>
            {view === "overview" && <Overview goMarket={goMarket} onOpenAI={() => setView("ai")} />}
            {view === "markets" && <Markets initialSymbol={marketSymbol} onSymbolConsumed={() => setMarketSymbol(undefined)} />}
            {view === "companies" && <Companies />}
            {view === "macro" && <Macro />}
            {view === "quant" && <QuantLab />}
            {view === "backtest" && <Backtesting />}
            {view === "scenario" && <ScenarioLab />}
            {view === "news" && <NewsIntel />}
            {view === "ai" && <QuantumAI />}
            {view === "portfolio" && <PortfolioSim />}
            {view === "reports" && <AlertsReports />}
            {view === "settings" && <SettingsView />}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
    </MotionConfig>
  );
}

export { getPrefs };
