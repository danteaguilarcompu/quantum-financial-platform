import { useRef, useState } from "react";
import { Check, Download, RotateCcw, Star, Upload, X } from "lucide-react";
import { DEFAULT_PREFS, THEMES, getPrefs, setPrefs, usePrefs } from "../prefs";
import { Card, btnCls, btnGhost, inputCls } from "../components/ui";

const ACCENTS = ["#6d8dff", "#38bdf8", "#2dd4bf", "#a78bfa", "#f59e0b", "#f472b6", "#22c55e", "#ef4444"];

function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="inline-flex overflow-hidden rounded-[var(--q-radius-sm)] border border-[var(--q-line)]">
      {options.map(([v, l]) => (
        <button key={v} onClick={() => onChange(v)}
          className={`px-3 py-1.5 text-sm transition ${value === v ? "bg-[var(--q-accent)] font-medium text-white" : "bg-[var(--q-panel2)] text-[var(--q-text2)] hover:text-[var(--q-text)]"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

function Toggle({ label, desc, checked, onChange }: { label: string; desc?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-3 rounded-[var(--q-radius-sm)] border border-[var(--q-line)] bg-[var(--q-panel2)] px-3 py-2 text-left transition hover:border-[var(--q-accent)]">
      <span>
        <span className="block text-sm text-[var(--q-text)]">{label}</span>
        {desc && <span className="block text-xs text-[var(--q-mut)]">{desc}</span>}
      </span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${checked ? "bg-[var(--q-accent)]" : "bg-[var(--q-line)]"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${checked ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

function Block({ title, children }: { title: string; children: any }) {
  return (
    <div>
      <div className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--q-mut)]">{title}</div>
      {children}
    </div>
  );
}

export default function AppearancePanel() {
  const p = usePrefs();
  const [wlInput, setWlInput] = useState("");
  const [savedFlash, setSavedFlash] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const flash = () => { setSavedFlash(true); setTimeout(() => setSavedFlash(false), 1600); };
  const update = (partial: Parameters<typeof setPrefs>[0]) => { setPrefs(partial); flash(); };

  const exportPrefs = () => {
    const blob = new Blob([JSON.stringify(getPrefs(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "quantum-preferencias.json"; a.click();
    URL.revokeObjectURL(a.href);
  };
  const importPrefs = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      if (typeof data !== "object" || !data) throw new Error("formato");
      setPrefs(data); flash();
    } catch { alert("No se pudo importar: el archivo no es un JSON de preferencias válido de QUANTUM."); }
  };

  return (
    <Card className="mb-4 px-5 py-5">
      <div className="mb-1 flex flex-wrap items-center gap-3">
        <h3 className="text-base font-semibold text-[var(--q-text)]">Personalización y apariencia</h3>
        {savedFlash && <span className="inline-flex items-center gap-1 text-xs text-[var(--q-up)]"><Check className="h-3.5 w-3.5" /> Guardado (equipo + backend)</span>}
        <span className="ml-auto text-xs text-[var(--q-mut)]">Se aplica al instante y persiste entre sesiones.</span>
      </div>
      <p className="mb-5 max-w-3xl text-sm text-[var(--q-mut)]">Tema, acento, densidad, tipografía, espacio de trabajo, watchlist y widgets del Overview. Todo se guarda en este navegador y en la base de datos local del proyecto.</p>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Block title="Mi espacio">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block"><span className="mb-1 block text-xs text-[var(--q-mut)]">Tu nombre (saludo y avatar)</span>
                <input className={`${inputCls} w-full`} value={p.displayName} placeholder="Ej.: Álex" onChange={(e) => update({ displayName: e.target.value })} /></label>
              <label className="block"><span className="mb-1 block text-xs text-[var(--q-mut)]">Nombre del workspace (cabecera)</span>
                <input className={`${inputCls} w-full`} value={p.workspaceName} onChange={(e) => update({ workspaceName: e.target.value })} /></label>
            </div>
          </Block>

          <Block title="Tema visual">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {THEMES.map((t) => {
                const active = p.themeId === t.id;
                return (
                  <button key={t.id} onClick={() => update({ themeId: t.id })}
                    className={`rounded-[var(--q-radius-sm)] border p-2.5 text-left transition ${active ? "border-[var(--q-accent)] ring-2 ring-[color-mix(in_srgb,var(--q-accent)_30%,transparent)]" : "border-[var(--q-line)] hover:border-[var(--q-accent)]"}`}
                    style={{ background: t.vars["--q-panel"] }}>
                    <span className="mb-2 flex gap-1.5">
                      <span className="h-4 w-4 rounded-full" style={{ background: t.vars["--q-accent"] }} />
                      <span className="h-4 w-4 rounded-full" style={{ background: t.vars["--q-accent2"] }} />
                      <span className="h-4 w-4 rounded-full border border-white/20" style={{ background: t.vars["--q-up"] }} />
                    </span>
                    <span className="block text-sm font-medium" style={{ color: t.vars["--q-text"] }}>{t.name}</span>
                    <span className="block text-[11px] leading-snug" style={{ color: t.vars["--q-mut"] }}>{t.desc}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-[var(--q-mut)]">Acento personal:</span>
              {ACCENTS.map((a) => (
                <button key={a} onClick={() => update({ customAccent: a })} title={a}
                  className={`h-6 w-6 rounded-full border-2 transition ${p.customAccent === a ? "border-white scale-110" : "border-transparent hover:scale-105"}`}
                  style={{ background: a }} />
              ))}
              <input type="color" value={p.customAccent || "#6d8dff"} onChange={(e) => update({ customAccent: e.target.value })}
                className="h-7 w-9 cursor-pointer rounded border border-[var(--q-line)] bg-transparent" title="Color personalizado" />
              {p.customAccent && <button className="text-xs text-[var(--q-accent)] hover:underline" onClick={() => update({ customAccent: "" })}>Usar acento del tema</button>}
            </div>
          </Block>

          <Block title="Densidad, radios y texto">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <label className="flex items-center gap-2 text-sm text-[var(--q-text2)]">Densidad
                <Seg value={p.density} onChange={(v) => update({ density: v })} options={[["compact", "Compacta"], ["comfortable", "Cómoda"], ["spacious", "Amplia"]]} /></label>
              <label className="flex items-center gap-2 text-sm text-[var(--q-text2)]">Esquinas
                <Seg value={p.radius} onChange={(v) => update({ radius: v })} options={[["sharp", "Rectas"], ["soft", "Suaves"], ["round", "Redondas"]]} /></label>
              <label className="flex items-center gap-2 text-sm text-[var(--q-text2)]">Tamaño de texto
                <Seg value={p.fontScale} onChange={(v) => update({ fontScale: v })} options={[["sm", "Pequeño"], ["md", "Normal"], ["lg", "Grande"]]} /></label>
              <label className="flex items-center gap-2 text-sm text-[var(--q-text2)]">Tipografía
                <Seg value={p.font} onChange={(v) => update({ font: v })} options={[["institucional", "Institucional"], ["sistema", "Sistema"], ["editorial", "Editorial"]]} /></label>
              <label className="flex items-center gap-2 text-sm text-[var(--q-text2)]">Ancho
                <Seg value={p.contentWidth} onChange={(v) => update({ contentWidth: v })} options={[["narrow", "Estrecho"], ["wide", "Ancho"], ["fluid", "Completo"]]} /></label>
            </div>
          </Block>
        </div>

        <div className="space-y-6">
          <Block title="Interfaz">
            <div className="space-y-2">
              <Toggle label="Menú lateral contraído (solo iconos)" checked={p.sidebarCollapsed} onChange={(v) => update({ sidebarCollapsed: v })} />
              <Toggle label="Fondo personalizado por capas" desc="Resplandores del acento, grano y viñeta tras la interfaz (abajo se elige estilo e intensidad)" checked={p.bgFx} onChange={(v) => update({ bgFx: v })} />
              <Toggle label="Reducir movimiento" desc="Casi sin animaciones ni transiciones" checked={p.reduceMotion} onChange={(v) => update({ reduceMotion: v })} />
            </div>
          </Block>

          <Block title="Fondo de la app">
            <div className="space-y-3">
              <label className="flex flex-wrap items-center gap-2 text-sm text-[var(--q-text2)]">Estilo
                <Seg value={p.bgStyle} onChange={(v) => update({ bgStyle: v })} options={[["aurora", "Aurora viva"], ["mesh", "Malla de luz"], ["grid", "Rejilla terminal"], ["minimal", "Minimalista"]]} /></label>
              <div>
                <div className="mb-1 flex items-center justify-between text-xs text-[var(--q-mut)]">
                  <span>Intensidad del fondo</span><span className="tabular-nums text-[var(--q-text2)]">{p.bgIntensity}%</span>
                </div>
                <input type="range" min={0} max={100} step={5} value={p.bgIntensity}
                  onChange={(e) => update({ bgIntensity: Number(e.target.value) })}
                  className="w-full accent-[var(--q-accent)]" />
                <div className="flex justify-between text-[10px] text-[var(--q-mut2)]"><span>Prácticamente plano</span><span>Presencia plena</span></div>
              </div>
              <p className="text-xs leading-relaxed text-[var(--q-mut)]">
                Aurora: dos resplandores que derivan lentamente. Malla: halo estático en tres puntos. Rejilla: plano técnico tipo terminal. Minimalista: un solo resplandor tenue. El grano y la viñeta se aplican en todos; con «reducir movimiento» la aurora se detiene.
              </p>
            </div>
          </Block>

          <Block title="Mi watchlist">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {p.watchlist.map((s) => (
                <span key={s} className="inline-flex items-center gap-1 rounded-full border border-[var(--q-line)] bg-[var(--q-panel2)] py-1 pl-3 pr-1.5 text-sm text-[var(--q-text)]">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{s}
                  <button onClick={() => update({ watchlist: p.watchlist.filter((w) => w !== s) })} className="rounded-full p-0.5 text-[var(--q-mut)] hover:text-[var(--q-down)]"><X className="h-3.5 w-3.5" /></button>
                </span>
              ))}
              {!p.watchlist.length && <span className="text-sm text-[var(--q-mut)]">Watchlist vacía. Añade símbolos y aparecerán en el Overview.</span>}
            </div>
            <div className="flex gap-2">
              <input className={inputCls} value={wlInput} placeholder="Símbolo (ej.: EURUSD=X)" onChange={(e) => setWlInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => { if (e.key === "Enter" && wlInput.trim()) { update({ watchlist: [...p.watchlist, wlInput.trim()] }); setWlInput(""); } }} />
              <button className={btnGhost} onClick={() => { if (wlInput.trim()) { update({ watchlist: [...p.watchlist, wlInput.trim()] }); setWlInput(""); } }}>+ Añadir</button>
            </div>
            <p className="mt-1.5 text-xs text-[var(--q-mut)]">También puedes añadir/quitar con la estrella ★ del buscador rápido de la barra superior.</p>
          </Block>

          <Block title="Overview a tu medida">
            <div className="space-y-2">
              <Toggle label="Mi watchlist" checked={p.dashWatchlist} onChange={(v) => update({ dashWatchlist: v })} />
              <Toggle label="Paneles de mercados" checked={p.dashMarkets} onChange={(v) => update({ dashMarkets: v })} />
              <Toggle label="Economía (World Bank)" checked={p.dashMacro} onChange={(v) => update({ dashMacro: v })} />
              <Toggle label="Titulares de noticias" checked={p.dashNews} onChange={(v) => update({ dashNews: v })} />
            </div>
          </Block>

          <Block title="Valores por defecto">
            <div className="flex flex-wrap gap-3">
              <label className="block"><span className="mb-1 block text-xs text-[var(--q-mut)]">Activo inicial en Markets</span>
                <input className={`${inputCls} w-36`} value={p.defaultSymbol} onChange={(e) => update({ defaultSymbol: e.target.value.toUpperCase() })} /></label>
              <label className="block"><span className="mb-1 block text-xs text-[var(--q-mut)]">Rango inicial</span>
                <select className={inputCls} value={p.defaultRange} onChange={(e) => update({ defaultRange: e.target.value })}>
                  <option value="1mo">1 mes</option><option value="3mo">3 meses</option><option value="6mo">6 meses</option>
                  <option value="1y">1 año</option><option value="2y">2 años</option><option value="5y">5 años</option><option value="max">Máximo</option>
                </select></label>
            </div>
          </Block>

          <Block title="Copia de seguridad de tus preferencias">
            <div className="flex flex-wrap gap-2">
              <button className={btnGhost} onClick={exportPrefs}><Download className="mr-1 inline h-4 w-4" />Exportar JSON</button>
              <button className={btnGhost} onClick={() => fileRef.current?.click()}><Upload className="mr-1 inline h-4 w-4" />Importar JSON</button>
              <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importPrefs(f); e.target.value = ""; }} />
              <button className={btnCls} onClick={() => { if (confirm("¿Restablecer todas las preferencias a los valores de fábrica?")) { setPrefs({ ...DEFAULT_PREFS }); flash(); } }}>
                <RotateCcw className="mr-1 inline h-4 w-4" />Restablecer</button>
            </div>
          </Block>
        </div>
      </div>
    </Card>
  );
}
