const API_BASE: string = (import.meta as any).env?.VITE_API_BASE || "";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(API_BASE + path, { headers: { "Content-Type": "application/json" }, ...init });
  if (!r.ok) {
    let detail = `HTTP ${r.status}`;
    try { detail = (await r.json()).detail || detail; } catch { /* noop */ }
    throw new Error(detail);
  }
  return r.json() as Promise<T>;
}

export const api = {
  health: () => req<any>("/api/health"),
  sources: () => req<any[]>("/api/data/sources"),
  quality: () => req<any>("/api/data/quality"),
  settings: () => req<any>("/api/settings"),
  overview: () => req<any>("/api/markets/overview"),
  marketSearch: (q: string) => req<any>(`/api/markets/search?q=${encodeURIComponent(q)}`),
  market: (symbol: string, range = "2y", interval = "1d") =>
    req<any>(`/api/markets/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`),
  marketCompare: (symbols: string[], range = "2y") =>
    req<any>("/api/markets/compare", { method: "POST", body: JSON.stringify({ symbols, range }) }),
  companySearch: (q: string) => req<any>(`/api/companies/search?q=${encodeURIComponent(q)}`),
  company: (ticker: string) => req<any>(`/api/companies/${encodeURIComponent(ticker)}`),
  macroLatest: (countries = "US,ES,DE,FR,IT,CN,JP,GB") => req<any>(`/api/macro/latest?countries=${countries}`),
  macroCatalog: () => req<any>("/api/macro/catalog"),
  wbSeries: (country: string, indicator: string) =>
    req<any>(`/api/macro/series/wb?country=${country}&indicator=${encodeURIComponent(indicator)}`),
  fredSeries: (code: string, cosd = "2000-01-01") => req<any>(`/api/macro/series/fred?code=${code}&cosd=${cosd}`),
  quantAnalyze: (body: any) => req<any>("/api/quant/analyze", { method: "POST", body: JSON.stringify(body) }),
  quantCorrelate: (body: any) => req<any>("/api/quant/correlate", { method: "POST", body: JSON.stringify(body) }),
  quantPca: (body: any) => req<any>("/api/quant/pca", { method: "POST", body: JSON.stringify(body) }),
  backtest: (body: any) => req<any>("/api/backtest/run", { method: "POST", body: JSON.stringify(body) }),
  scenario: (body: any) => req<any>("/api/scenario/run", { method: "POST", body: JSON.stringify(body) }),
  news: (category = "economia", q = "") =>
    req<any>(`/api/news?category=${category}&q=${encodeURIComponent(q)}`),
  aiInvestigate: (question: string) =>
    req<any>("/api/ai/investigate", { method: "POST", body: JSON.stringify({ question }) }),
  portfolios: () => req<any>("/api/portfolios"),
  createPortfolio: (name: string, cash: number) =>
    req<any>("/api/portfolios", { method: "POST", body: JSON.stringify({ name, cash }) }),
  portfolio: (id: number) => req<any>(`/api/portfolios/${id}`),
  addTrade: (pid: number, body: any) =>
    req<any>(`/api/portfolios/${pid}/trades`, { method: "POST", body: JSON.stringify(body) }),
  alerts: () => req<any>("/api/alerts"),
  createAlert: (body: any) => req<any>("/api/alerts", { method: "POST", body: JSON.stringify(body) }),
  checkAlerts: () => req<any>("/api/alerts/check", { method: "POST" }),
  reports: () => req<any>("/api/reports"),
  createReport: (body: any) => req<any>("/api/reports/generate", { method: "POST", body: JSON.stringify(body) }),
};

export function fmt(v: any, digits = 2): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v !== "number" || !isFinite(v)) return String(v);
  return v.toLocaleString("es-ES", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}
export function fmtBig(v: any): string {
  if (typeof v !== "number") return "—";
  const a = Math.abs(v);
  if (a >= 1e12) return `${(v / 1e12).toFixed(2)} B (×10¹²)`;
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)} mil M`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)} M`;
  return fmt(v, 2);
}
export const pctColor = (v: any) => (typeof v === "number" ? (v >= 0 ? "text-[var(--q-up)]" : "text-[var(--q-down)]") : "text-[var(--q-text2)]");
