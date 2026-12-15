"""Conector de mercado. Primario: Yahoo Finance chart API (gratuita, no oficial,
datos con retraso — se etiqueta). Respaldo Stooq: hoy devuelve un JS anti-bot,
por lo que falla de forma explícita en vez de inventar datos."""

import hashlib
from datetime import datetime, timezone

import httpx
import pandas as pd

from .. import db

UA = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) QUANTUM/1.0",
    "Accept": "application/json",
}
SOURCE = "Yahoo Finance chart API (no oficial, con retraso)"
TTL = 900  # 15 min

OVERVIEW_SYMBOLS = [
    ("^GSPC", "S&P 500", "Índice"),
    ("^IXIC", "Nasdaq Composite", "Índice"),
    ("^DJI", "Dow Jones", "Índice"),
    ("^STOXX50E", "Euro Stoxx 50", "Índice"),
    ("^FTSE", "FTSE 100", "Índice"),
    ("^N225", "Nikkei 225", "Índice"),
    ("^IBEX", "IBEX 35", "Índice"),
    ("^VIX", "VIX volatilidad", "Índice"),
    ("EURUSD=X", "EUR/USD", "Divisa"),
    ("GBPUSD=X", "GBP/USD", "Divisa"),
    ("USDJPY=X", "USD/JPY", "Divisa"),
    ("GC=F", "Oro futuros", "Materia prima"),
    ("CL=F", "Petróleo WTI", "Materia prima"),
    ("BZ=F", "Petróleo Brent", "Materia prima"),
    ("BTC-USD", "Bitcoin", "Cripto"),
    ("ETH-USD", "Ethereum", "Cripto"),
    ("AAPL", "Apple", "Acción"),
    ("MSFT", "Microsoft", "Acción"),
    ("NVDA", "NVIDIA", "Acción"),
    ("AMZN", "Amazon", "Acción"),
    ("SPY", "SPDR S&P 500 ETF", "ETF"),
    ("QQQ", "Invesco QQQ", "ETF"),
    ("GLD", "SPDR Gold", "ETF"),
    ("TLT", "iShares 20Y Treasury", "ETF"),
    ("SAN.MC", "Banco Santander", "Acción ES"),
    ("BBVA.MC", "BBVA", "Acción ES"),
    ("ITX.MC", "Inditex", "Acción ES"),
    ("IBE.MC", "Iberdrola", "Acción ES"),
]

SECTORS = {
    "AAPL": "Tecnología",
    "MSFT": "Tecnología",
    "NVDA": "Tecnología",
    "GOOGL": "Tecnología",
    "AMZN": "Consumo discrecional",
    "META": "Tecnología",
    "TSLA": "Automoción",
    "JPM": "Financiero",
    "BAC": "Financiero",
    "XOM": "Energía",
    "CVX": "Energía",
    "SPY": "ETF diversificado",
    "QQQ": "ETF tecnología",
    "GLD": "ETF materias primas",
    "TLT": "ETF renta fija",
    "BTC-USD": "Cripto",
    "ETH-USD": "Cripto",
    "SAN.MC": "Financiero (ES)",
    "BBVA.MC": "Financiero (ES)",
    "ITX.MC": "Consumo (ES)",
    "IBE.MC": "Energía (ES)",
}


class MarketError(RuntimeError):
    pass


def _cache_key(symbol, rng, interval):
    return "mkt:" + hashlib.sha256(f"{symbol}|{rng}|{interval}".encode()).hexdigest()


def fetch_chart(symbol: str, rng: str = "2y", interval: str = "1d") -> dict:
    """Devuelve {bars:[{date,time,open,high,low,close,volume}], meta, source, stale}."""
    key = _cache_key(symbol, rng, interval)
    cached, stale = db.cache_get(key, TTL)
    if cached and not stale:
        return cached | {"stale": False, "cached": True}
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{httpx.URL(path=symbol).path if False else symbol}?range={rng}&interval={interval}&includePrePost=false"
    try:
        r = httpx.get(url, headers=UA, timeout=25, follow_redirects=True)
        r.raise_for_status()
        payload = r.json()
        result = (payload.get("chart") or {}).get("result")
        if not result:
            err = ((payload.get("chart") or {}).get("error") or {}).get(
                "description", "sin resultados"
            )
            raise MarketError(f"Yahoo sin datos para '{symbol}': {err}")
        res = result[0]
        q = res["indicators"]["quote"][0]
        ts = res.get("timestamp") or []
        bars = []
        for i, t in enumerate(ts):
            c = q["close"][i] if i < len(q.get("close", [])) else None
            if c is None:
                continue
            bars.append(
                {
                    "time": int(t),
                    "date": datetime.fromtimestamp(int(t), tz=timezone.utc)
                    .date()
                    .isoformat(),
                    "open": q["open"][i],
                    "high": q["high"][i],
                    "low": q["low"][i],
                    "close": c,
                    "volume": q.get("volume", [None] * len(ts))[i],
                }
            )
        if not bars:
            raise MarketError(f"Sin barras válidas para '{symbol}' en rango {rng}")
        meta = res.get("meta", {})
        out = {
            "symbol": symbol,
            "bars": bars,
            "source": SOURCE,
            "fetched_at": datetime.now(timezone.utc).isoformat(),
            "meta": {
                "currency": meta.get("currency"),
                "exchange": meta.get("fullExchangeName") or meta.get("exchangeName"),
                "instrumentType": meta.get("instrumentType"),
                "timezone": meta.get("timezone"),
                "regularMarketPrice": meta.get("regularMarketPrice"),
                "previousClose": meta.get("chartPreviousClose")
                or meta.get("previousClose"),
                "fiftyTwoWeekHigh": meta.get("fiftyTwoWeekHigh"),
                "fiftyTwoWeekLow": meta.get("fiftyTwoWeekLow"),
                "marketState": meta.get("marketState"),
                "delayed_note": "Precio con retraso según proveedor; no tiempo real garantizado.",
            },
        }
        db.cache_set(key, out, SOURCE)
        db.log_fetch(SOURCE, symbol, True, f"{len(bars)} barras {rng}/{interval}")
        return out | {"stale": False, "cached": False}
    except Exception as e:
        db.log_fetch(SOURCE, symbol, False, str(e)[:300])
        if cached:
            return cached | {
                "stale": True,
                "cached": True,
                "warning": f"Fuente no disponible ({e}); se devuelve caché obsoleta.",
            }
        # Intento Stooq (documentado): si también falla, error claro con ambas causas
        stooq_err = ""
        try:
            fetch_stooq(symbol)
        except Exception as e2:
            stooq_err = str(e2)
        raise MarketError(
            f"Mercado no disponible para '{symbol}'. Yahoo: {e}. Stooq: {stooq_err}"
        )


def fetch_stooq(symbol: str) -> pd.DataFrame:
    s = symbol.lower()
    if s.startswith("^"):
        s = s[1:] + ".us" if False else s
    url = f"https://stooq.com/q/d/l/?s={s}&i=d"
    r = httpx.get(url, headers=UA, timeout=20, follow_redirects=True)
    text = r.text
    if "<html" in text[:200].lower() or "__verify" in text:
        raise MarketError(
            "Stooq devuelve muro anti-bot (JS challenge); conector en espera de acceso."
        )
    raise MarketError("Stooq sin datos utilizables en este momento.")


def search_symbols(q: str) -> list:
    url = f"https://query1.finance.yahoo.com/v1/finance/search?q={httpx.QueryParams({'q': q})['q'] if False else q}&quotesCount=12&newsCount=0"
    r = httpx.get(url, headers=UA, timeout=20)
    r.raise_for_status()
    quotes = (r.json() or {}).get("quotes", [])
    return [
        {
            "symbol": x.get("symbol"),
            "name": x.get("shortname") or x.get("longname"),
            "exchange": x.get("exchDisp"),
            "type": x.get("quoteType"),
            "sector": SECTORS.get(x.get("symbol"), "Sin clasificar"),
        }
        for x in quotes
        if x.get("symbol")
    ]


def bars_dataframe(result: dict) -> pd.DataFrame:
    df = pd.DataFrame(result["bars"])
    for col in ["open", "high", "low", "close", "volume"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    return df.dropna(subset=["close"]).reset_index(drop=True)
