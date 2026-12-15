from datetime import datetime, timezone
from typing import Optional

import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

from . import ai, backtest, db, quant, scenario
from .config import llm_status
from .connectors import company as company_conn
from .connectors import macro as macro_conn
from .connectors import market as market_conn
from .connectors import news as news_conn
from .indicators import add_indicators, clean_list, summarize
from .reports import build_markdown, build_pdf

app = FastAPI(title="QUANTUM", version="1.0.0")

import os as _os

_extra_origins = [
    o.strip() for o in _os.getenv("QUANTUM_CORS_ORIGINS", "").split(",") if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"] + _extra_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup():
    db.init_db()


def _err(e, status=502):
    raise HTTPException(status_code=status, detail=str(e))


# ---------------- salud / datos ----------------
@app.get("/api/health")
def health():
    return {
        "service": "QUANTUM backend",
        "ok": True,
        "time": datetime.now(timezone.utc).isoformat(),
        "llm": llm_status(),
    }


@app.get("/api/data/sources")
def data_sources():
    return [
        {
            "name": "Yahoo Finance chart/search API",
            "use": "OHLCV, metadatos, búsqueda de símbolos",
            "key": "No",
            "status": "Activo (no oficial, con retraso)",
        },
        {
            "name": "Stooq CSV",
            "use": "Respaldo histórico pretendido",
            "key": "No",
            "status": "Bloqueado por muro anti-bot (error explícito en conector)",
        },
        {
            "name": "World Bank API v2",
            "use": "PIB, inflación, desempleo, población, deuda…",
            "key": "No",
            "status": "Activo",
        },
        {
            "name": "FRED (fredgraph.csv)"
            if not llm_status()["fred_api_key"]
            else "FRED API oficial",
            "use": "Series EEUU: tipos, IPC/PCE, bonos, empleo…",
            "key": "No vía CSV"
            if not llm_status()["fred_api_key"]
            else "Sí (configurada)",
            "status": "Activo",
        },
        {
            "name": "SEC EDGAR",
            "use": "Tickers y estados financieros XBRL",
            "key": "No (User-Agent)",
            "status": "Activo",
        },
        {
            "name": "RSS Fed/BCE/Google News",
            "use": "Noticias económicas",
            "key": "No",
            "status": "Activo",
        },
    ]


@app.get("/api/data/quality")
def data_quality():
    logs = db.rows(
        "SELECT source, target, ok, detail, at FROM fetch_log ORDER BY id DESC LIMIT 50"
    )
    fails = db.rows("SELECT COUNT(*) n FROM fetch_log WHERE ok=0")
    total = db.rows("SELECT COUNT(*) n FROM fetch_log")
    return {
        "fetch_total": total[0]["n"],
        "fetch_failures": fails[0]["n"],
        "recent": logs,
        "note": "Trazabilidad de cada fetch: fuente, destino, éxito y error.",
    }


@app.get("/api/settings")
def settings():
    return {
        "llm": llm_status(),
        "note": "Las claves nunca llegan al frontend; aquí solo booleanos.",
    }


@app.get("/api/prefs")
def prefs_get():
    import json as _json

    rows = db.rows("SELECT key, value FROM prefs")
    prefs = {}
    for r in rows:
        try:
            prefs[r["key"]] = _json.loads(r["value"])
        except Exception:
            prefs[r["key"]] = r["value"]
    return {
        "prefs": prefs,
        "note": "Preferencias de interfaz persistidas en backend (sin secretos).",
    }


class PrefsReq(BaseModel):
    prefs: dict


@app.put("/api/prefs")
def prefs_put(req: PrefsReq):
    import json as _json

    allowed = {k: v for k, v in req.prefs.items() if isinstance(k, str) and len(k) < 60}
    for k, v in allowed.items():
        db.exec_sql(
            "INSERT INTO prefs(key,value,updated) VALUES(?,?,?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated=excluded.updated",
            (k, _json.dumps(v)[:4000], datetime.now(timezone.utc).isoformat()),
        )
    return {"saved": sorted(allowed.keys())}


# ---------------- mercados ----------------
def _market_payload(symbol: str, rng: str, interval: str):
    res = market_conn.fetch_chart(symbol, rng, interval)
    df = add_indicators(market_conn.bars_dataframe(res))
    summary = summarize(df)
    step = max(len(df) // 600, 1)
    candles = [
        {
            "time": int(r["time"]),
            "open": float(r["open"]),
            "high": float(r["high"]),
            "low": float(r["low"]),
            "close": float(r["close"]),
        }
        for _, r in df.iloc[::step].iterrows()
    ]
    series = {
        k: clean_list(df[k].iloc[::step])
        for k in ["sma20", "sma50", "rsi", "macd", "boll_up", "boll_low"]
    }
    dates = [str(x) for x in df["date"].iloc[::step]]
    volumes = clean_list(df["volume"].iloc[::step], 0)
    return {
        "symbol": symbol,
        "source": res["source"],
        "fetched_at": res["fetched_at"],
        "stale": res.get("stale", False),
        "cached": res.get("cached", False),
        "warning": res.get("warning") or res["meta"].get("delayed_note"),
        "meta": res["meta"],
        "summary": summary,
        "sector": market_conn.SECTORS.get(symbol.upper(), "Sin clasificar"),
        "dates": dates,
        "candles": candles,
        "volume": volumes,
        "indicators": series,
        "full_last_date": summary["last_date"],
    }


def _overview_one(item):
    sym, label, cat = item
    try:
        res = market_conn.fetch_chart(sym, "3mo", "1d")
        df = market_conn.bars_dataframe(res)
        close = pd.to_numeric(df["close"], errors="coerce")

        def var(n):
            return (
                round(float((close.iloc[-1] / close.iloc[-1 - n] - 1) * 100), 2)
                if len(close) > n
                else None
            )

        return {
            "symbol": sym,
            "label": label,
            "category": cat,
            "price": float(close.iloc[-1]),
            "date": str(df["date"].iloc[-1]),
            "change_1d_pct": var(1),
            "change_1m_pct": var(21),
            "change_3m_pct": var(63),
            "currency": res["meta"].get("currency"),
        }
    except Exception as e:
        return {"symbol": sym, "label": label, "category": cat, "error": str(e)[:160]}


@app.get("/api/markets/overview")
def markets_overview():
    # Paralelo (10 hilos): en serverless el secuencial de 28 símbolos expiraría.
    from concurrent.futures import ThreadPoolExecutor

    with ThreadPoolExecutor(max_workers=10) as ex:
        out = list(ex.map(_overview_one, market_conn.OVERVIEW_SYMBOLS))
    return {
        "items": out,
        "source": market_conn.SOURCE,
        "note": "Precios con retraso; ver fecha de cada fila.",
    }


@app.get("/api/markets/search")
def markets_search(q: str):
    try:
        return {"items": market_conn.search_symbols(q)}
    except Exception as e:
        _err(e)


@app.get("/api/markets/{symbol}")
def market_detail(symbol: str, range: str = "2y", interval: str = "1d"):
    try:
        return _market_payload(symbol.upper(), range, interval)
    except Exception as e:
        _err(e)


class CompareReq(BaseModel):
    symbols: list[str]
    range: str = "2y"


@app.post("/api/markets/compare")
def markets_compare(req: CompareReq):
    series, errors = {}, {}
    for sym in req.symbols[:6]:
        try:
            res = market_conn.fetch_chart(sym.upper(), req.range, "1d")
            df = market_conn.bars_dataframe(res)
            s = df.set_index("date")["close"].astype(float)
            series[sym.upper()] = (s / s.iloc[0] * 100).round(2).to_dict()
        except Exception as e:
            errors[sym] = str(e)[:200]
    # alinear por fecha común conservando lo disponible por símbolo
    dates = sorted({d for s in series.values() for d in s.keys()})
    out = {sym: [s.get(d) for d in dates] for sym, s in series.items()}
    return {
        "dates": dates,
        "series_rebased100": out,
        "errors": errors,
        "range": req.range,
        "note": "Base 100 en la primera fecha disponible de cada activo.",
    }


# ---------------- empresas ----------------
@app.get("/api/companies/search")
def companies_search(q: str):
    try:
        return {"items": company_conn.search_companies(q)}
    except Exception as e:
        _err(e)


@app.get("/api/companies/{ticker}")
def company_detail(ticker: str):
    try:
        return company_conn.company_financials(ticker)
    except ValueError as e:
        _err(e, 404)
    except Exception as e:
        _err(e)


# ---------------- macro ----------------
@app.get("/api/macro/catalog")
def macro_catalog():
    return {"world_bank": macro_conn.WB_INDICATORS, "fred": macro_conn.FRED_SERIES}


@app.get("/api/macro/latest")
def macro_latest(countries: str = "US,ES,DE,FR,IT,CN,JP,GB"):
    cs = [c.strip() for c in countries.split(",") if c.strip()][:8]
    try:
        items = macro_conn.fetch_wb_latest(cs, list(macro_conn.WB_INDICATORS.keys()))
        return {
            "items": items,
            "source": macro_conn.WB_SOURCE,
            "frequency": "Anual (World Bank)",
        }
    except Exception as e:
        _err(e)


@app.get("/api/macro/series/wb")
def macro_series_wb(country: str, indicator: str):
    try:
        return macro_conn.fetch_wb(country.upper(), indicator)
    except Exception as e:
        _err(e)


@app.get("/api/macro/series/fred")
def macro_series_fred(code: str, cosd: str = "1990-01-01"):
    try:
        return macro_conn.fetch_fred(code.upper(), cosd)
    except Exception as e:
        _err(e)


# ---------------- quant ----------------
def _df_for(symbol: str, rng: str = "5y") -> pd.DataFrame:
    res = market_conn.fetch_chart(symbol.upper(), rng, "1d")
    return add_indicators(market_conn.bars_dataframe(res)), res


class QuantReq(BaseModel):
    symbol: str = "SPY"
    range: str = "5y"
    model: str = "stats"
    p_order: int = 5
    horizon: int = 10
    sims: int = 2000
    seed: int = 42


@app.post("/api/quant/analyze")
def quant_analyze(req: QuantReq):
    try:
        df, res = _df_for(req.symbol, req.range)
        rets = pd.Series(
            pd.to_numeric(df["close"], errors="coerce").pct_change().to_numpy(),
            index=pd.to_datetime(df["date"]),
        )
        out = {
            "symbol": req.symbol.upper(),
            "source": res["source"],
            "stats": quant.describe_returns(rets),
            "ewma_volatility": quant.ewma_volatility(rets),
        }
        if req.model == "ar":
            out["model"] = quant.ar_forecast(
                pd.to_numeric(df["close"]).to_numpy(), req.p_order, req.horizon
            )
        elif req.model == "montecarlo":
            mu = float(rets.mean() * 252)
            sigma = float(rets.std() * np_sqrt252())
            out["model"] = quant.monte_carlo_gbm(
                float(df["close"].iloc[-1]), mu, sigma, 252, req.sims, req.seed
            )
        elif req.model == "kmeans":
            out["model"] = quant.kmeans_analysis(rets.to_numpy() * 100, 3, req.seed)
        return out
    except Exception as e:
        _err(e)


def np_sqrt252():
    import numpy as np

    return float(np.sqrt(252))


class CorrReq(BaseModel):
    x_symbol: str
    y_symbol: str = "^GSPC"
    range: str = "5y"


@app.post("/api/quant/correlate")
def quant_correlate(req: CorrReq):
    try:
        dx, rx = _df_for(req.x_symbol, req.range)
        dy, ry = _df_for(req.y_symbol, req.range)
        sx = pd.Series(
            pd.to_numeric(dx["close"]).pct_change().to_numpy(),
            index=pd.to_datetime(dx["date"]),
        )
        sy = pd.Series(
            pd.to_numeric(dy["close"]).pct_change().to_numpy(),
            index=pd.to_datetime(dy["date"]),
        )
        return {
            "x": req.x_symbol.upper(),
            "y": req.y_symbol.upper(),
            "source": rx["source"],
            "result": quant.correlation_pair(sx, sy),
        }
    except Exception as e:
        _err(e)


class PcaReq(BaseModel):
    symbols: list[str]
    range: str = "3y"


@app.post("/api/quant/pca")
def quant_pca(req: PcaReq):
    try:
        cols = {}
        for sym in req.symbols[:8]:
            df, _ = _df_for(sym, req.range)
            cols[sym.upper()] = pd.Series(
                pd.to_numeric(df["close"]).pct_change().to_numpy(),
                index=pd.to_datetime(df["date"]),
            )
        mat = pd.DataFrame(cols)
        return quant.pca_analysis(mat)
    except Exception as e:
        _err(e)


# ---------------- backtest / escenarios ----------------
class BacktestReq(BaseModel):
    symbol: str = "SPY"
    range: str = "5y"
    strategy: str = "sma_cross"
    params: dict = {}
    fee_bps: float = 10
    slippage_bps: float = 5
    test_start: Optional[str] = None


@app.post("/api/backtest/run")
def backtest_run(req: BacktestReq):
    try:
        df, res = _df_for(req.symbol, req.range)
        out = backtest.run_backtest(
            df, req.strategy, req.params, req.fee_bps, req.slippage_bps, req.test_start
        )
        return out | {"symbol": req.symbol.upper(), "source": res["source"]}
    except ValueError as e:
        _err(e, 400)
    except Exception as e:
        _err(e)


class ScenarioReq(BaseModel):
    base_value: float = 100.0
    variables: list[dict]
    sims: int = 5000
    seed: int = 42


@app.post("/api/scenario/run")
def scenario_run(req: ScenarioReq):
    if not req.variables:
        _err("Añade al menos una variable con elasticidad.", 400)
    return scenario.run_scenario(req.base_value, req.variables, req.sims, req.seed)


# ---------------- noticias ----------------
@app.get("/api/news")
def news(category: str = "economia", q: str = ""):
    try:
        return news_conn.fetch_news(category, q)
    except Exception as e:
        _err(e)


# ---------------- IA ----------------
class AiReq(BaseModel):
    question: str


@app.post("/api/ai/investigate")
def ai_investigate(req: AiReq):
    try:
        return ai.investigate(req.question)
    except ValueError as e:
        _err(e, 400)
    except Exception as e:
        _err(e)


# ---------------- portfolio ----------------
class PortfolioReq(BaseModel):
    name: str
    cash: float = 100000


class TradeReq(BaseModel):
    symbol: str
    side: str
    qty: float
    price: Optional[float] = None


@app.get("/api/portfolios")
def portfolios_list():
    items = db.rows("SELECT * FROM portfolios ORDER BY id DESC")
    return {"items": items, "note": "Dinero virtual. Sin conexión a brokers."}


@app.post("/api/portfolios")
def portfolios_create(req: PortfolioReq):
    pid = db.exec_sql(
        "INSERT INTO portfolios(name,cash,created) VALUES(?,?,?)",
        (req.name, req.cash, datetime.now(timezone.utc).isoformat()),
    )
    return {"id": pid, "name": req.name, "cash": req.cash}


@app.post("/api/portfolios/{pid}/trades")
def portfolios_trade(pid: int, req: TradeReq):
    price = req.price
    if price is None:
        try:
            res = market_conn.fetch_chart(req.symbol.upper(), "5d", "1d")
            price = float(res["meta"]["regularMarketPrice"])
        except Exception as e:
            _err(f"Sin precio de mercado para registrar la operación: {e}", 400)
    tid = db.exec_sql(
        "INSERT INTO trades(portfolio_id,symbol,side,qty,price,at) VALUES(?,?,?,?,?,?)",
        (
            pid,
            req.symbol.upper(),
            req.side,
            req.qty,
            price,
            datetime.now(timezone.utc).isoformat(),
        ),
    )
    return {
        "trade_id": tid,
        "price_used": price,
        "price_source": "Yahoo (o manual si se indicó)",
    }


@app.get("/api/portfolios/{pid}")
def portfolios_detail(pid: int):
    pf = db.rows("SELECT * FROM portfolios WHERE id=?", (pid,))
    if not pf:
        _err("Cartera no encontrada", 404)
    trades = db.rows("SELECT * FROM trades WHERE portfolio_id=? ORDER BY id", (pid,))
    holdings = {}
    cash = pf[0]["cash"]
    for t in trades:
        s = t["symbol"]
        holdings.setdefault(s, 0.0)
        if t["side"] == "buy":
            holdings[s] += t["qty"]
            cash -= t["qty"] * t["price"]
        else:
            holdings[s] -= t["qty"]
            cash += t["qty"] * t["price"]
    positions, errors = [], []
    total = cash
    sector_exposure = {}
    for sym, qty in holdings.items():
        if qty == 0:
            continue
        try:
            res = market_conn.fetch_chart(sym, "5d", "1d")
            price = float(res["meta"]["regularMarketPrice"])
            val = qty * price
            total += val
            sec = market_conn.SECTORS.get(sym, "Sin clasificar")
            sector_exposure[sec] = sector_exposure.get(sec, 0) + val
            positions.append(
                {
                    "symbol": sym,
                    "qty": qty,
                    "price": price,
                    "value": val,
                    "currency": res["meta"].get("currency"),
                    "sector": sec,
                }
            )
        except Exception as e:
            errors.append(f"{sym}: {e}")
    return {
        "portfolio": pf[0],
        "cash": round(cash, 2),
        "total_value": round(total, 2),
        "positions": positions,
        "sector_exposure": sector_exposure,
        "trades": trades,
        "errors": errors,
        "note": "Valoración con último precio Yahoo disponible (con retraso). Costes no incluidos salvo precio manual.",
    }


# ---------------- alertas ----------------
class AlertReq(BaseModel):
    kind: str  # price_above | price_below | rsi_above | rsi_below | fred_above | fred_below
    target: str
    operator: str = ">"
    threshold: float


@app.get("/api/alerts")
def alerts_list():
    return {
        "items": db.rows("SELECT * FROM alerts ORDER BY id DESC"),
        "hits": db.rows(
            "SELECT ah.*, a.kind, a.target FROM alert_hits ah JOIN alerts a ON a.id=ah.alert_id ORDER BY ah.id DESC LIMIT 30"
        ),
    }


@app.post("/api/alerts")
def alerts_create(req: AlertReq):
    aid = db.exec_sql(
        "INSERT INTO alerts(kind,target,operator,threshold,enabled,created) VALUES(?,?,?,?,1,?)",
        (
            req.kind,
            req.target.upper(),
            req.operator,
            req.threshold,
            datetime.now(timezone.utc).isoformat(),
        ),
    )
    return {"id": aid}


def _evaluate(alert) -> dict:
    kind, target, thr = alert["kind"], alert["target"], alert["threshold"]
    observed = None
    if kind.startswith("price"):
        res = market_conn.fetch_chart(target, "5d", "1d")
        observed = float(res["meta"]["regularMarketPrice"])
        source = res["source"]
    elif kind.startswith("rsi"):
        df, res = _df_for(target, "3mo")
        observed = float(pd.to_numeric(df["rsi"]).iloc[-1])
        source = res["source"] + " (RSI14 calculado)"
    elif kind.startswith("fred"):
        fred = macro_conn.fetch_fred(target, "2020-01-01")
        observed = float(fred["observations"][-1]["value"])
        source = fred["source"]
    else:
        raise ValueError(f"Tipo de alerta no soportado: {kind}")
    triggered = observed > thr if "above" in kind else observed < thr
    return {
        "observed": observed,
        "triggered": triggered,
        "source": source,
        "at": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/alerts/check")
def alerts_check():
    results = []
    for a in db.rows("SELECT * FROM alerts WHERE enabled=1"):
        try:
            ev = _evaluate(a)
            db.exec_sql(
                "INSERT INTO alert_hits(alert_id,observed,detail,at) VALUES(?,?,?,?)",
                (
                    a["id"],
                    ev["observed"],
                    f"{a['kind']} {a['target']} obs={ev['observed']} src={ev['source']}",
                    ev["at"],
                ),
            )
            results.append({"alert": a, **ev})
        except Exception as e:
            results.append({"alert": a, "error": str(e)[:200]})
    return {
        "results": results,
        "note": "Comprobación contra datos reales en este momento.",
    }


# ---------------- informes ----------------
class ReportReq(BaseModel):
    title: str
    rtype: str = "Informe de investigación"
    question: str = ""
    payload: dict = {}


@app.post("/api/reports/generate")
def reports_generate(req: ReportReq):
    md = build_markdown(req.title, req.rtype, req.question, req.payload)
    rid = db.exec_sql(
        "INSERT INTO reports(title,rtype,question,body_md,payload,created) VALUES(?,?,?,?,?,?)",
        (
            req.title,
            req.rtype,
            req.question,
            md,
            str(req.payload)[:20000],
            datetime.now(timezone.utc).isoformat(),
        ),
    )
    return {
        "id": rid,
        "markdown": md,
        "sections": [
            "Resumen ejecutivo",
            "Pregunta",
            "Datos",
            "Fuentes",
            "Metodología",
            "Resultados",
            "Limitaciones",
            "Conclusiones",
        ],
    }


@app.get("/api/reports")
def reports_list():
    return {
        "items": db.rows(
            "SELECT id,title,rtype,question,created FROM reports ORDER BY id DESC"
        )
    }


@app.get("/api/reports/{rid}/export")
def reports_export(rid: int, format: str = "md"):
    rows = db.rows("SELECT title, body_md FROM reports WHERE id=?", (rid,))
    if not rows:
        _err("Informe no encontrado", 404)
    if format == "pdf":
        pdf = build_pdf(rows[0]["title"], rows[0]["body_md"])
        return Response(
            pdf,
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename=quantum-{rid}.pdf"},
        )
    return Response(
        rows[0]["body_md"],
        media_type="text/markdown",
        headers={"Content-Disposition": f"attachment; filename=quantum-{rid}.md"},
    )


# Servir el frontend compilado desde el mismo servicio (un solo origen en producción,
# p. ej. Render). Solo si QUANTUM_SERVE_FRONTEND=1 y existe frontend/dist.
import os as _os2
from pathlib import Path as _Path

if _os2.getenv("QUANTUM_SERVE_FRONTEND") == "1":
    _dist = _Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
    if _dist.exists():
        from fastapi.staticfiles import StaticFiles

        app.mount("/", StaticFiles(directory=str(_dist), html=True), name="frontend")
