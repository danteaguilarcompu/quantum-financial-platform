"""Empresas: SEC EDGAR (company_tickers + companyfacts XBRL). Precio Yahoo solo
para ratios de mercado, etiquetado con su fuente y fecha."""

from datetime import datetime, timezone

import httpx

from .. import db
from ..config import SEC_USER_AGENT
from . import market as market_conn

SEC_SOURCE = "SEC EDGAR (XBRL companyfacts)"
HEADERS = {"User-Agent": SEC_USER_AGENT, "Accept-Encoding": "gzip, deflate", "Host": ""}


def _headers():
    h = {"User-Agent": SEC_USER_AGENT, "Accept-Encoding": "gzip, deflate"}
    return h


_TICKERS = None


def tickers_map() -> dict:
    global _TICKERS
    if _TICKERS is not None:
        return _TICKERS
    cached, _ = db.cache_get("sec:tickers", 7 * 86400)
    if cached:
        _TICKERS = cached
        return cached
    r = httpx.get(
        "https://www.sec.gov/files/company_tickers.json", headers=_headers(), timeout=30
    )
    r.raise_for_status()
    raw = r.json()
    m = {
        v["ticker"]: {"cik": int(v["cik_str"]), "name": v["title"]}
        for v in raw.values()
    }
    db.cache_set("sec:tickers", m, SEC_SOURCE)
    db.log_fetch(SEC_SOURCE, "company_tickers.json", True, f"{len(m)} tickers")
    _TICKERS = m
    return m


def search_companies(q: str, limit: int = 15) -> list:
    q = q.upper()
    hits = []
    for t, info in tickers_map().items():
        if q in t or q in info["name"].upper():
            hits.append({"ticker": t, "name": info["name"], "cik": info["cik"]})
            if len(hits) >= limit:
                break
    return hits


CONCEPTS = {
    "revenue": [
        "RevenueFromContractWithCustomerExcludingAssessedTax",
        "Revenues",
        "SalesRevenueNet",
    ],
    "net_income": ["NetIncomeLoss"],
    "operating_income": ["OperatingIncomeLoss"],
    "gross_profit": ["GrossProfit"],
    "assets": ["Assets"],
    "liabilities": ["Liabilities"],
    "equity": ["StockholdersEquity"],
    "cash": ["CashAndCashEquivalentsAtCarryingValue"],
    "ocf": ["NetCashProvidedByUsedInOperatingActivities"],
    "capex": ["PaymentsToAcquirePropertyPlantAndEquipment"],
    "eps_diluted": ["EarningsPerShareDiluted"],
    "shares": ["CommonStockSharesOutstanding"],
    "debt_long": ["LongTermDebtNoncurrent"],
    "debt_current": ["DebtCurrent"],
}


def _pick(facts: dict, keys: list):
    """Devuelve (etiqueta_periodo, valor, serie_anual) usando el primer concepto presente."""
    gaap = (facts.get("facts") or {}).get("us-gaap", {})
    for k in keys:
        node = gaap.get(k)
        if not node:
            continue
        units = node.get("units", {})
        unit_key = next(
            (u for u in ("USD", "shares", "USD/shares") if u in units), None
        )
        if not unit_key:
            continue
        entries = units[unit_key]
        annual = [
            e
            for e in entries
            if str(e.get("form", "")).startswith("10-K") and e.get("val") is not None
        ]
        annual.sort(key=lambda e: e.get("end", ""))
        return k, annual
    return None, []


def _latest(annual):
    return annual[-1] if annual else None


def company_financials(ticker: str) -> dict:
    ticker = ticker.upper()
    m = tickers_map()
    if ticker not in m:
        raise ValueError(f"Ticker no encontrado en SEC: {ticker}")
    info = m[ticker]
    cik10 = str(info["cik"]).zfill(10)
    cached, stale = db.cache_get(f"sec:facts:{cik10}", 86400)
    if cached and not stale:
        facts = cached
    else:
        r = httpx.get(
            f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik10}.json",
            headers=_headers(),
            timeout=30,
        )
        r.raise_for_status()
        facts = r.json()
        db.cache_set(f"sec:facts:{cik10}", facts, SEC_SOURCE)
        db.log_fetch(SEC_SOURCE, f"CIK{cik10}", True, ticker)

    vals, series = {}, {}
    for label, keys in CONCEPTS.items():
        concept, annual = _pick(facts, keys)
        last = _latest(annual)
        vals[label] = {
            "value": last["val"] if last else None,
            "period_end": last.get("end") if last else None,
            "form": last.get("form") if last else None,
            "concept": concept,
        }
        series[label] = [
            {"period_end": e.get("end"), "value": e.get("val"), "form": e.get("form")}
            for e in annual[-12:]
        ]

    def v(k):
        return vals[k]["value"]

    ratios = {}

    def ratio(name, num, den, note=""):
        ratios[name] = {
            "value": (num / den)
            if (num is not None and den not in (None, 0))
            else None,
            "note": note,
        }

    ratio(
        "roe", v("net_income"), v("equity"), "Beneficio neto / Patrimonio (anual 10-K)"
    )
    ratio("roa", v("net_income"), v("assets"), "Beneficio neto / Activos (anual 10-K)")
    ratio(
        "margen_operativo",
        v("operating_income"),
        v("revenue"),
        "Resultado operativo / Ingresos",
    )
    ratio("margen_neto", v("net_income"), v("revenue"), "Beneficio neto / Ingresos")
    ratio("margen_bruto", v("gross_profit"), v("revenue"), "Beneficio bruto / Ingresos")
    debt = None
    if v("debt_long") is not None or v("debt_current") is not None:
        debt = (v("debt_long") or 0) + (v("debt_current") or 0)
    ratio(
        "deuda_patrimonio",
        debt,
        v("equity"),
        "(Deuda LP + deuda circulante) / Patrimonio",
    )
    fcf = None
    if v("ocf") is not None:
        fcf = v("ocf") - abs(v("capex") or 0) if v("capex") is not None else v("ocf")
    ratios["fcf"] = {"value": fcf, "note": "Flujo operativo − Capex (anual 10-K)"}

    # Ratio de mercado (Yahoo, etiquetado): PER con EPS diluido anual
    market_note = None
    price = None
    per = None
    try:
        chart = market_conn.fetch_chart(ticker, "5d", "1d")
        price = chart["meta"].get("regularMarketPrice")
        eps = v("eps_diluted")
        if price is not None and eps not in (None, 0):
            per = price / eps
        market_note = f"Precio Yahoo {price} ({chart['meta'].get('currency')}); PER = precio / EPS diluido anual SEC."
    except Exception as e:
        market_note = f"Sin precio disponible para PER: {e}"
    ratios["per"] = {"value": per, "note": market_note}

    return {
        "ticker": ticker,
        "name": info["name"],
        "cik": info["cik"],
        "source": SEC_SOURCE,
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "latest": vals,
        "ratios": ratios,
        "series_annual": series,
        "period_warning": "Valores 'latest' = último 10-K anual disponible por concepto; no mezclar con TTM sin indicarlo.",
    }
