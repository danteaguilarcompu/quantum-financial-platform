"""Noticias vía RSS reales. El extracto es el del propio feed (sin resumir inventado).
Se conservan fecha de publicación y enlace a la fuente original."""

import hashlib
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from urllib.parse import urlparse

import httpx

from .. import db

SOURCE = "RSS (Fed / BCE / Google News RSS)"
UA = {"User-Agent": "Mozilla/5.0 QUANTUM/1.0"}

FEEDS = {
    "bancos_centrales": [
        "https://www.federalreserve.gov/feeds/press_all.xml",
        "https://www.ecb.europa.eu/rss/press.html",
    ],
    "economia": [
        "https://news.google.com/rss/search?q=econom%C3%ADa+inflaci%C3%B3n+tipos+de+inter%C3%A9s+when%3A2d&hl=es&gl=ES&ceid=ES%3Aes"
    ],
    "mercados": [
        "https://news.google.com/rss/search?q=mercados+bolsa+wall+street+when%3A2d&hl=es&gl=ES&ceid=ES%3Aes"
    ],
    "empresas": [
        "https://news.google.com/rss/search?q=resultados+empresas+tecnolog%C3%ADa+when%3A2d&hl=es&gl=ES&ceid=ES%3Aes"
    ],
    "energia": [
        "https://news.google.com/rss/search?q=petr%C3%B3leo+energ%C3%ADa+OPEP+when%3A2d&hl=es&gl=ES&ceid=ES%3Aes"
    ],
    "espana": [
        "https://news.google.com/rss/search?q=Espa%C3%B1a+PIB+IPC+empleo+when%3A2d&hl=es&gl=ES&ceid=ES%3Aes"
    ],
}

KNOWN_TICKERS = [
    "AAPL",
    "MSFT",
    "NVDA",
    "AMZN",
    "GOOGL",
    "META",
    "TSLA",
    "JPM",
    "SAN.MC",
    "BBVA.MC",
    "ITX.MC",
    "IBE.MC",
]
KEYWORD_COUNTRIES = {
    "españa": "España",
    "estados unidos": "EE.UU.",
    "china": "China",
    "japón": "Japón",
    "alemania": "Alemania",
    "francia": "Francia",
    "reino unido": "Reino Unido",
    "eurozona": "Eurozona",
}


def _text(item, tag):
    el = item.find(tag)
    return (el.text or "").strip() if el is not None and el.text else ""


def _clean(html_text: str) -> str:
    return re.sub(r"<[^>]+>", "", html_text or "").strip()[:600]


def _parse_rss(text: str, category: str) -> list:
    root = ET.fromstring(text)
    items = []
    for item in root.iter("item"):
        title = _text(item, "title")
        link = _text(item, "link")
        if not title or not link:
            continue
        desc = _clean(_text(item, "description"))
        pub = _text(item, "pubDate")
        hay = (title + " " + desc).upper()
        tickers = [t for t in KNOWN_TICKERS if t in hay]
        countries = [v for k, v in KEYWORD_COUNTRIES.items() if k.upper() in hay]
        src = urlparse(link).netloc.replace("news.google.com", "Google News")
        items.append(
            {
                "title": title,
                "link": link,
                "published": pub,
                "extract": desc,
                "source_domain": src,
                "category": category,
                "mentions_tickers": tickers,
                "mentions_countries": countries,
                "note": "Extracto literal del feed RSS; verifica en la fuente original.",
            }
        )
    return items


def fetch_news(category: str = "economia", query: str = "") -> dict:
    if query:
        urls = [
            f"https://news.google.com/rss/search?q={query}+when%3A3d&hl=es&gl=ES&ceid=ES%3Aes"
        ]
        category = "busqueda"
    else:
        urls = FEEDS.get(category, FEEDS["economia"])
    key = "rss:" + hashlib.sha256("|".join(urls).encode()).hexdigest()
    cached, stale = db.cache_get(key, 1800)
    if cached and not stale:
        return cached | {"stale": False, "cached": True}
    all_items, errors = [], []
    for u in urls:
        try:
            r = httpx.get(u, headers=UA, timeout=25, follow_redirects=True)
            r.raise_for_status()
            all_items.extend(_parse_rss(r.text, category))
        except Exception as e:
            errors.append(f"{u}: {e}")
            db.log_fetch(SOURCE, u, False, str(e)[:200])
    if not all_items and cached:
        return cached | {
            "stale": True,
            "cached": True,
            "warning": "RSS no disponible; caché anterior.",
        }
    if not all_items:
        raise RuntimeError("Sin noticias: " + "; ".join(errors))
    out = {
        "source": SOURCE,
        "category": category,
        "query": query,
        "items": all_items[:60],
        "errors": errors,
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "warning_publication": "La fecha mostrada es la de publicación del feed, no verificada como fecha del acontecimiento.",
    }
    db.cache_set(key, out, SOURCE)
    return out | {"stale": False, "cached": False}
