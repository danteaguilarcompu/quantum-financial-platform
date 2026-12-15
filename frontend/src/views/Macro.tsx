import { useEffect, useState } from "react";
import { Globe2 } from "lucide-react";
import { api, fmt } from "../api";
import { AreaLine, MultiLine } from "../components/Charts";
import { Card, ErrorBox, Field, SectionTitle, SourceNote, Spinner, btnCls, inputCls } from "../components/ui";

const COUNTRIES = [["US", "Estados Unidos"], ["ES", "España"], ["DE", "Alemania"], ["FR", "Francia"], ["IT", "Italia"], ["CN", "China"], ["JP", "Japón"], ["GB", "Reino Unido"]];
// Tile-grid aproximado del mapa mundial (posiciones relativas, no geografía exacta)
const TILE_POS: Record<string, [number, number]> = {
  US: [1, 1], GB: [5, 0], FR: [5, 1], DE: [6, 1], IT: [6, 2], ES: [5, 2], CN: [9, 1], JP: [11, 1],
};

export default function Macro() {
  const [latest, setLatest] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [fredCode, setFredCode] = useState("DGS10");
  const [fred, setFred] = useState<any>(null);
  const [wbCountry, setWbCountry] = useState("ES");
  const [wbInd, setWbInd] = useState("NY.GDP.MKTP.CD");
  const [wb, setWb] = useState<any>(null);
  const [cmpCountry, setCmpCountry] = useState("US,ES,DE,CN");
  const [cmp, setCmp] = useState<any[]>([]);

  const loadFred = async (code: string) => {
    setErr("");
    try { setFred(await api.fredSeries(code, "2010-01-01")); }
    catch (e: any) { setErr(e.message); setFred(null); }
  };
  const loadWb = async (c: string, ind: string) => {
    setErr("");
    try { setWb(await api.wbSeries(c, ind)); }
    catch (e: any) { setErr(e.message); setWb(null); }
  };

  useEffect(() => {
    (async () => {
      try {
        const [lat, cat] = await Promise.all([api.macroLatest("US,ES,DE,FR,IT,CN,JP,GB"), api.macroCatalog()]);
        setLatest(lat.items || []); setCatalog(cat);
      } catch (e: any) { setErr(e.message); }
      finally { setLoading(false); }
      loadFred("DGS10"); loadWb("ES", "NY.GDP.MKTP.CD");
    })();
  }, []);

  const loadCompare = async () => {
    setErr("");
    try {
      const cs = cmpCountry.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean).slice(0, 6);
      const res = await Promise.allSettled(cs.map((c) => api.wbSeries(c, "FP.CPI.TOTL.ZG")));
      const series: any[] = [];
      res.forEach((r, i) => {
        if (r.status === "fulfilled") {
          (r.value.observations || []).forEach((o: any) => {
            const row = series.find((x) => x.date === o.date) || { date: o.date };
            if (!series.includes(row)) series.push(row);
            row[cs[i]] = o.value;
          });
        }
      });
      setCmp(series.sort((a, b) => String(a.date).localeCompare(String(b.date))));
    } catch (e: any) { setErr(e.message); }
  };

  const growth = latest.filter((m) => m.indicator === "NY.GDP.MKTP.KD.ZG");
  const tileColor = (v: number) => v >= 3 ? "bg-emerald-500/25 border-emerald-600/60" : v >= 0 ? "bg-sky-500/20 border-sky-600/50" : "bg-red-500/25 border-red-600/60";

  return (
    <div>
      <SectionTitle title="Macroeconomic Intelligence" sub="World Bank (anual, mundial) + FRED (EEUU, alta frecuencia). España/Eurozona anual vía World Bank; sin inventar series mensuales." />
      {loading && <Spinner />}
      {err && <ErrorBox error={err} />}

      <Card className="mb-4 px-4 py-4">
        <div className="mb-3 flex items-center gap-2 text-sm font-medium text-[var(--q-text2)]">
          <Globe2 className="h-4 w-4 text-[var(--q-accent)]" /> GLOBAL ECONOMY MAP — crecimiento del PIB (tile-map, último dato World Bank)
        </div>
        <div className="mx-auto grid max-w-3xl grid-cols-2 gap-2 sm:grid-cols-4">
          {COUNTRIES.map(([code, name]) => {
            const g = growth.find((m) => m.country === code);
            return (
              <div key={code}
                className={`rounded-[var(--q-radius-sm)] border px-2 py-3 text-center transition hover:scale-[1.02] ${g ? tileColor(g.value) : "border-[var(--q-line)] bg-[var(--q-panel2)]"}`}
                title={`${name}: ${g ? `${fmt(g.value)}% (${g.date})` : "sin dato"}`}>
                <div className="text-xs font-bold text-[var(--q-text)]">{code}</div>
                <div className="truncate text-[10px] text-[var(--q-mut)]">{name}</div>
                <div className="text-xs tabular-nums text-[var(--q-text2)]">{g ? `${fmt(g.value, 1)}% · ${g.date}` : "—"}</div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-center text-xs text-[var(--q-mut)]">Tile-map por regiones (América · Europa · Asia-Pacífico en orden de lectura). Verde ≥3%, azul 0–3%, rojo &lt;0%. Datos: World Bank, NY.GDP.MKTP.KD.ZG.</p>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="px-4 py-4">
          <div className="mb-3 text-sm font-semibold text-[var(--q-text)]">Serie FRED (EEUU)</div>
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <Field label="Serie catalogada">
              <select className={inputCls} value={fredCode} onChange={(e) => { setFredCode(e.target.value); loadFred(e.target.value); }}>
                {Object.entries(catalog?.fred || {}).map(([k, v]: any) => <option key={k} value={k}>{k} — {v[0]}</option>)}
              </select>
            </Field>
            <button className={btnCls} onClick={() => loadFred(fredCode)}>Actualizar</button>
          </div>
          {fred ? (
            <>
              <AreaLine data={fred.observations.slice(-400).map((o: any) => ({ date: o.date, value: o.value }))} dataKey="value" name={`${fredCode} (${fred.unit})`} height={240} />
              <SourceNote source={fred.source} fetchedAt={fred.fetched_at} stale={fred.stale} warning={fred.warning} />
              <p className="text-xs text-[var(--q-mut)]">{fred.label} · {fred.frequency} · {fred.unit} · última obs: {fred.observations.at(-1)?.date} = {fred.observations.at(-1)?.value}</p>
            </>
          ) : <p className="py-8 text-sm text-[var(--q-mut)]">Selecciona una serie.</p>}
        </Card>

        <Card className="px-4 py-4">
          <div className="mb-3 text-sm font-semibold text-[var(--q-text)]">Serie World Bank por país</div>
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <Field label="País (ISO2)">
              <select className={inputCls} value={wbCountry} onChange={(e) => { setWbCountry(e.target.value); loadWb(e.target.value, wbInd); }}>
                {COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n} ({c})</option>)}
              </select>
            </Field>
            <Field label="Indicador">
              <select className={inputCls} value={wbInd} onChange={(e) => { setWbInd(e.target.value); loadWb(wbCountry, e.target.value); }}>
                {Object.entries(catalog?.world_bank || {}).map(([k, v]: any) => <option key={k} value={k}>{v[0]}</option>)}
              </select>
            </Field>
            <button className={btnCls} onClick={() => loadWb(wbCountry, wbInd)}>Actualizar</button>
          </div>
          {wb ? (
            <>
              <AreaLine data={wb.observations.map((o: any) => ({ date: o.date, value: o.value }))} dataKey="value" name={`${wb.label} (${wb.unit})`} height={240} />
              <SourceNote source={wb.source} fetchedAt={wb.fetched_at} stale={wb.stale} warning={wb.warning} />
            </>
          ) : <p className="py-8 text-sm text-[var(--q-mut)]">Selecciona país e indicador.</p>}
        </Card>
      </div>

      <Card className="mt-4 px-4 py-4">
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <div>
            <div className="text-sm font-semibold text-[var(--q-text)]">Comparar inflación IPC (% anual) entre economías</div>
            <div className="text-xs text-[var(--q-mut)]">World Bank FP.CPI.TOTL.ZG. Correlación ≠ causalidad al cruzarla con mercados.</div>
          </div>
          <Field label="Países ISO2 (coma)">
            <input className={inputCls} value={cmpCountry} onChange={(e) => setCmpCountry(e.target.value)} />
          </Field>
          <button className={btnCls} onClick={loadCompare}>Comparar</button>
        </div>
        {cmp.length ? <MultiLine data={cmp} height={240} lines={cmpCountry.split(",").map((s, i) => ({ key: s.trim().toUpperCase(), color: ["var(--q-accent)", "#22c55e", "var(--q-accent2)", "#f59e0b", "#ef4444", "#38bdf8"][i % 6] }))} /> :
          <p className="py-6 text-sm text-[var(--q-mut)]">Pulsa Comparar para cargar las series.</p>}
      </Card>

      <Card className="mt-4 overflow-hidden">
        <div className="border-b border-[var(--q-line)] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--q-mut)]">Últimos valores World Bank</div>
        <div className="max-h-96 overflow-auto scroll-thin">
          <table className="w-full text-sm">
            <tbody className="divide-y divide-[var(--q-line2)]">
              {latest.map((m: any, i: number) => (
                <tr key={i}>
                  <td className="px-4 py-2 text-[var(--q-text2)]">{m.country_name || m.country} <span className="text-[var(--q-mut)]">({m.country})</span></td>
                  <td className="px-4 py-2 text-[var(--q-mut)]">{m.label}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-[var(--q-text)]">{fmt(m.value)} <span className="text-xs text-[var(--q-mut)]">{m.unit} · {m.date}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
