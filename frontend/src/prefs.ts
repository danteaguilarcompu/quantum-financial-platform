import { useSyncExternalStore } from "react";

/** Sistema de personalización QUANTUM: temas por variables CSS, persistencia
 *  local (localStorage) + backend (SQLite /api/prefs). Sin secretos aquí. */

export interface Prefs {
  themeId: string;
  customAccent: string; // "" = acento del tema
  density: "compact" | "comfortable" | "spacious";
  radius: "sharp" | "soft" | "round";
  font: "institucional" | "sistema" | "editorial";
  fontScale: "sm" | "md" | "lg";
  sidebarCollapsed: boolean;
  bgFx: boolean;
  bgStyle: "aurora" | "mesh" | "grid" | "minimal";
  bgIntensity: number; // 0-100
  reduceMotion: boolean;
  workspaceName: string;
  displayName: string;
  watchlist: string[];
  defaultSymbol: string;
  defaultRange: string;
  dashMarkets: boolean;
  dashMacro: boolean;
  dashNews: boolean;
  dashWatchlist: boolean;
  contentWidth: "fluid" | "wide" | "narrow";
}

export const DEFAULT_PREFS: Prefs = {
  themeId: "quantum",
  customAccent: "",
  density: "comfortable",
  radius: "soft",
  font: "institucional",
  fontScale: "md",
  sidebarCollapsed: false,
  bgFx: true,
  bgStyle: "aurora",
  bgIntensity: 70,
  reduceMotion: false,
  workspaceName: "QUANTUM",
  displayName: "",
  watchlist: ["AAPL", "NVDA", "^GSPC", "SAN.MC"],
  defaultSymbol: "AAPL",
  defaultRange: "2y",
  dashMarkets: true,
  dashMacro: true,
  dashNews: true,
  dashWatchlist: true,
  contentWidth: "wide",
};

export interface ThemeDef { id: string; name: string; desc: string; vars: Record<string, string> }

export const THEMES: ThemeDef[] = [
  {
    id: "quantum", name: "Quantum", desc: "Azul–violeta institucional, el original",
    vars: { "--q-bg": "#060a13", "--q-sidebar": "#080d18", "--q-panel": "#0b1220", "--q-panel2": "#0f1729",
      "--q-line": "#1c2942", "--q-line2": "#141f33", "--q-text": "#e6edf7", "--q-text2": "#c9d4e6",
      "--q-mut": "#8b9bb4", "--q-mut2": "#5b6b85", "--q-accent": "#6d8dff", "--q-accent2": "#a78bfa",
      "--q-accent-hover": "#5878e8", "--q-up": "#22c55e", "--q-down": "#ef4444", "--q-grid": "#16223a" },
  },
  {
    id: "midnight", name: "Medianoche", desc: "Azul profundo con cian eléctrico",
    vars: { "--q-bg": "#04070f", "--q-sidebar": "#050b18", "--q-panel": "#0a1122", "--q-panel2": "#0d1730",
      "--q-line": "#1b2a4a", "--q-line2": "#12203c", "--q-text": "#eaf2ff", "--q-text2": "#c3d4f2",
      "--q-mut": "#7f96bd", "--q-mut2": "#50658a", "--q-accent": "#38bdf8", "--q-accent2": "#818cf8",
      "--q-accent-hover": "#0ea5e9", "--q-up": "#34d399", "--q-down": "#f87171", "--q-grid": "#13233f" },
  },
  {
    id: "carbon", name: "Carbono", desc: "Grafito neutro con ámbar cálido",
    vars: { "--q-bg": "#0a0a0b", "--q-sidebar": "#0d0d0f", "--q-panel": "#131316", "--q-panel2": "#1a1a1e",
      "--q-line": "#26262b", "--q-line2": "#1e1e22", "--q-text": "#f4f4f5", "--q-text2": "#d4d4d8",
      "--q-mut": "#a1a1aa", "--q-mut2": "#71717a", "--q-accent": "#f59e0b", "--q-accent2": "#f97316",
      "--q-accent-hover": "#d97706", "--q-up": "#4ade80", "--q-down": "#f87171", "--q-grid": "#202025" },
  },
  {
    id: "aurora", name: "Aurora", desc: "Verde azulado con violeta, pantalla de trading",
    vars: { "--q-bg": "#050d12", "--q-sidebar": "#06131a", "--q-panel": "#0a1a22", "--q-panel2": "#0e2430",
      "--q-line": "#17404d", "--q-line2": "#0f2e3a", "--q-text": "#e6fff8", "--q-text2": "#c2e8dd",
      "--q-mut": "#7fa8a0", "--q-mut2": "#4d7268", "--q-accent": "#2dd4bf", "--q-accent2": "#a78bfa",
      "--q-accent-hover": "#14b8a6", "--q-up": "#4ade80", "--q-down": "#fb7185", "--q-grid": "#0f2b36" },
  },
  {
    id: "daylight", name: "Luz institucional", desc: "Tema claro profesional para trabajo diurno",
    vars: { "--q-bg": "#edf0f5", "--q-sidebar": "#ffffff", "--q-panel": "#ffffff", "--q-panel2": "#f3f6fa",
      "--q-line": "#d9e1ee", "--q-line2": "#e7ecf4", "--q-text": "#0e1b2c", "--q-text2": "#31465f",
      "--q-mut": "#5f7189", "--q-mut2": "#93a4bb", "--q-accent": "#2563eb", "--q-accent2": "#7c3aed",
      "--q-accent-hover": "#1d4ed8", "--q-up": "#16a34a", "--q-down": "#dc2626", "--q-grid": "#dbe2ef" },
  },
];

const RADIUS: Record<Prefs["radius"], [string, string]> = {
  sharp: ["6px", "4px"], soft: ["14px", "9px"], round: ["22px", "14px"],
};
const DENSITY: Record<Prefs["density"], Record<string, string>> = {
  compact: { "--q-navpy": "0.32rem", "--q-cardp": "0.65rem", "--q-statpy": "0.55rem" },
  comfortable: { "--q-navpy": "0.5rem", "--q-cardp": "1rem", "--q-statpy": "0.75rem" },
  spacious: { "--q-navpy": "0.68rem", "--q-cardp": "1.3rem", "--q-statpy": "1rem" },
};
const FONTSCALE: Record<Prefs["fontScale"], string> = { sm: "14px", md: "16px", lg: "18px" };
const LS_KEY = "quantum-prefs-v1";

function loadLocal(): Partial<Prefs> {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || "{}"); } catch { return {}; }
}
function sanitize(p: Prefs): Prefs {
  const wl = Array.isArray(p.watchlist) ? [...new Set(p.watchlist.map((s) => String(s).trim().toUpperCase()).filter(Boolean))].slice(0, 24) : DEFAULT_PREFS.watchlist;
  const intensity = Math.min(100, Math.max(0, Number(p.bgIntensity ?? DEFAULT_PREFS.bgIntensity) || 0));
  return { ...p, watchlist: wl, workspaceName: (p.workspaceName || "QUANTUM").slice(0, 28), bgIntensity: intensity };
}

export function applyPrefs(p: Prefs) {
  const theme = THEMES.find((t) => t.id === p.themeId) || THEMES[0];
  const root = document.documentElement;
  for (const [k, v] of Object.entries(theme.vars)) root.style.setProperty(k, v);
  if (p.customAccent && /^#[0-9a-f]{6}$/i.test(p.customAccent)) {
    root.style.setProperty("--q-accent", p.customAccent);
    root.style.setProperty("--q-accent-hover", p.customAccent);
  }
  const [r, rs] = RADIUS[p.radius] || RADIUS.soft;
  root.style.setProperty("--q-radius", r);
  root.style.setProperty("--q-radius-sm", rs);
  for (const [k, v] of Object.entries(DENSITY[p.density] || DENSITY.comfortable)) root.style.setProperty(k, v);
  root.style.fontSize = FONTSCALE[p.fontScale] || "16px";
  root.style.setProperty("--q-bgi", String(p.bgIntensity ?? 60));
  root.dataset.theme = theme.id;
  root.dataset.font = p.font;
  root.dataset.motion = p.reduceMotion ? "reduce" : "full";
}

export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/* ---- Store ---- */
let current: Prefs = sanitize({ ...DEFAULT_PREFS, ...loadLocal() });
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let applyingRemote = false;

function notify() { listeners.forEach((l) => l()); }
function persistRemote(p: Prefs) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fetch("/api/prefs", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prefs: p }) }).catch(() => {});
  }, 400);
}

export function getPrefs(): Prefs { return current; }

export function setPrefs(partial: Partial<Prefs>) {
  current = sanitize({ ...current, ...partial });
  try { localStorage.setItem(LS_KEY, JSON.stringify(current)); } catch {}
  applyPrefs(current);
  notify();
  if (!applyingRemote) persistRemote(current);
}

export async function initPrefs() {
  applyPrefs(current);
  try {
    const r = await fetch("/api/prefs");
    if (r.ok) {
      const data = await r.json();
      const remote = (data?.prefs || {}) as Partial<Prefs>;
      if (Object.keys(remote).length) {
        applyingRemote = true;
        current = sanitize({ ...current, ...remote });
        try { localStorage.setItem(LS_KEY, JSON.stringify(current)); } catch {}
        applyPrefs(current);
        applyingRemote = false;
        notify();
      }
    }
  } catch { /* backend aún no listo: manda localStorage */ }
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => current,
    () => current
  );
}
