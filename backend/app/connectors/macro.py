"""Macro: World Bank API v2 (anual, mundial, sin clave) + FRED fredgraph.csv
(mensual EEUU, sin clave; si hay FRED_API_KEY se usa la API oficial)."""

import hashlib
import io
from datetime import datetime, timezone

import httpx
import pandas as pd

from .. import db
from ..config import FRED_API_KEY

WB_INDICATORS = {
    "NY.GDP.MKTP.CD": ("PIB (US$ corrientes)", "US$"),
    "NY.GDP.PCAP.CD": ("PIB per cápita (US$)", "US$"),
    "NY.GDP.MKTP.KD.ZG": ("Crecimiento del PIB", "% anual"),
    "FP.CPI.TOTL.ZG": ("Inflación IPC", "% anual"),
    "SL.UEM.TOTL.ZS": ("Desempleo", "% población activa"),
    "SP.POP.TOTL": ("Población", "personas"),
    "NE.TRD.GNFS.ZS": ("Apertura comercial", "% PIB"),
    "GC.DOD.TOTL.GD.ZS": ("Deuda pública", "% PIB"),
    "FS.AST.PRVT.GD.ZS": ("Crédito privado", "% PIB"),
}

FRED_SERIES = {
    "FEDFUNDS": ("Tipo de fondos federales (efectivo)", "%", "Mensual"),
    "DGS10": ("Rendimiento bono 10Y EEUU", "%", "Diaria"),
    "DGS2": ("Rendimiento bono 2Y EEUU", "%", "Diaria"),
    "T10Y2Y": ("Pendiente curva 10Y-2Y", "pp", "Diaria"),
    "CPIAUCSL": ("IPC EEUU (índice)", "índice 1982-84=100", "Mensual"),
    "PCEPI": ("Índice de precios PCE", "índice 2017=100", "Mensual"),
    "UNRATE": ("Tasa de desempleo EEUU", "%", "Mensual"),
    "GDPC1": ("PIB real EEUU", "miles de millones $ encadenados", "Trimestral"),
    "SP500": ("S&P 500 (FRED)", "índice", "Diaria"),
    "VIXCLS": ("VIX cierre", "índice", "Diaria"),
    "DEXUSEU": ("USD por EUR (tipo Fred)", "USD/EUR", "Diaria"),
    "INDPRO": ("Producción industrial EEUU", "índice 2017=100", "Mensual"),
    "RSAFS": ("Ventas minoristas EEUU", "millones $", "Mensual"),
    "BAMLH0A0HYM2": ("Spread bono basura EEUU", "%", "Diaria"),
    "UMCSENT": ("Confianza del consumidor (UMichigan)", "índice", "Mensual"),
}

WB_SOURCE = "World Bank Open Data API v2"
FRED_SOURCE = "FRED (fredgraph.csv público)" if not FRED_API_KEY else "FRED API oficial"


def _key(prefix, *parts):
    return prefix + hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()


def fetch_wb(country: str, indicator: str, per_page: int = 60) -> dict:
    key = _key("wb:", country, indicator, per_page)
    cached, stale = db.cache_get(key, 86400)
    if cached and not stale:
        return cached | {"stale": False, "cached": True}
    url = (
        f"https://api.worldbank.org/v2/country/{country}/indicator/{indicator}"
        f"?format=json&per_page={per_page}&date=1960:2100"
    )
    try:
        r = httpx.get(url, headers={"User-Agent": "QUANTUM/1.0"}, timeout=25)
        r.raise_for_status()
        data = r.json()
        rows = data[1] or []
        obs = [
            {
                "date": x["date"],
                "value": x["value"],
                "country": (x.get("country") or {}).get("value"),
            }
            for x in rows
            if x.get("value") is not None
        ]
        obs.sort(key=lambda x: x["date"])
        label, unit = WB_INDICATORS.get(indicator, (indicator, ""))
        out = {
            "source": WB_SOURCE,
            "indicator": indicator,
            "label": label,
            "unit": unit,
            "country": country,
            "observations": obs,
            "fetched_at": datetime.now(timezone.utc).isoformat(),
        }
        db.cache_set(key, out, WB_SOURCE)
        db.log_fetch(WB_SOURCE, f"{country}/{indicator}", True, f"{len(obs)} obs")
        return out | {"stale": False, "cached": False}
    except Exception as e:
        db.log_fetch(WB_SOURCE, f"{country}/{indicator}", False, str(e)[:200])
        if cached:
            return cached | {
                "stale": True,
                "cached": True,
                "warning": "World Bank no disponible; caché.",
            }
        raise RuntimeError(f"World Bank no disponible ({country}/{indicator}): {e}")


def fetch_wb_latest(countries: list, indicators: list) -> list:
    results = []
    for c in countries:
        for ind in indicators:
            try:
                s = fetch_wb(c, ind, per_page=5)
                obs = s["observations"]
                if obs:
                    last = obs[-1]
                    results.append(
                        {
                            "country": c,
                            "country_name": last.get("country"),
                            "indicator": ind,
                            "label": s["label"],
                            "unit": s["unit"],
                            "date": last["date"],
                            "value": last["value"],
                            "source": s["source"],
                        }
                    )
            except Exception:
                continue
    return results


def fetch_fred(code: str, cosd: str = "1990-01-01") -> dict:
    if code not in FRED_SERIES:
        raise ValueError(f"Serie FRED no catalogada: {code}")
    key = _key("fred:", code, cosd)
    cached, stale = db.cache_get(key, 3600)
    if cached and not stale:
        return cached | {"stale": False, "cached": True}
    label, unit, freq = FRED_SERIES[code]
    try:
        if FRED_API_KEY:
            url = (
                f"https://api.stlouisfed.org/fred/series/observations?series_id={code}"
                f"&observation_start={cosd}&api_key={FRED_API_KEY}&file_type=json"
            )
            r = httpx.get(url, headers={"User-Agent": "QUANTUM/1.0"}, timeout=25)
            r.raise_for_status()
            obs_raw = r.json().get("observations", [])
            obs = [
                {"date": o["observation_date"], "value": float(o["value"])}
                for o in obs_raw
                if o.get("value") not in (".", "", None)
            ]
        else:
            url = (
                f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={code}&cosd={cosd}"
            )
            r = httpx.get(
                url, headers={"User-Agent": "Mozilla/5.0 QUANTUM/1.0"}, timeout=25
            )
            r.raise_for_status()
            df = pd.read_csv(io.StringIO(r.text))
            col = df.columns[1] if len(df.columns) > 1 else df.columns[0]
            df[code] = df[col]
            df = df.dropna(subset=[code])
            obs = [
                {"date": str(d)[:10], "value": float(v)}
                for d, v in zip(df.iloc[:, 0], df[code])
            ]
        out = {
            "source": FRED_SOURCE,
            "indicator": code,
            "label": label,
            "unit": unit,
            "frequency": freq,
            "observations": obs,
            "fetched_at": datetime.now(timezone.utc).isoformat(),
        }
        db.cache_set(key, out, FRED_SOURCE)
        db.log_fetch(FRED_SOURCE, code, True, f"{len(obs)} obs")
        return out | {"stale": False, "cached": False}
    except Exception as e:
        db.log_fetch(FRED_SOURCE, code, False, str(e)[:200])
        if cached:
            return cached | {
                "stale": True,
                "cached": True,
                "warning": "FRED no disponible; caché.",
            }
        raise RuntimeError(f"FRED no disponible ({code}): {e}")
