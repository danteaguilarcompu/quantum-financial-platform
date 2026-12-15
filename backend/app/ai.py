"""Quantum AI: pipeline determinista multi-etapa que ejecuta herramientas reales
(datos + estadística). Si hay LLM configurado, solo redacta el informe final sobre
la evidencia calculada; nunca se le pide inventar cifras. Sin LLM, la síntesis es
plantillada a partir de los números verificados."""

import json
import re
from datetime import datetime, timezone

import httpx
import pandas as pd

from .config import (
    ANTHROPIC_API_KEY,
    ANTHROPIC_MODEL,
    OPENAI_API_KEY,
    OPENAI_MODEL,
    llm_status,
)
from .connectors import macro as macro_conn
from .connectors import market as market_conn
from .indicators import add_indicators, summarize
from .quant import correlation_pair, describe_returns

TICKER_RE = re.compile(r"\$?([A-Z]{1,5}(?:\.[A-Z]{1,3})?)\b")
STOP = {
    "QUE",
    "COMO",
    "CÓMO",
    "HA",
    "DE",
    "LA",
    "EL",
    "LOS",
    "LAS",
    "UNA",
    "UN",
    "EN",
    "Y",
    "A",
    "EEUU",
    "EE.UU.",
}


def _detect_tickers(question: str) -> list:
    """Tickers: token $XXX (cualquier capitalización) o token TODO MAYÚSCULAS
    (2-5 letras) en el texto original. Evita confundir palabras españolas."""
    found = []
    for m in re.finditer(
        r"\$([A-Za-z]{1,5}(?:\.[A-Za-z]{1,3})?)|\b([A-Z]{2,5}(?:\.[A-Z]{1,3})?)\b",
        question,
    ):
        t = (m.group(1) or m.group(2) or "").upper()
        if t and t not in STOP and t not in found:
            found.append(t)
    return found[:3]


def _call_llm(evidence: dict, question: str) -> str:
    status = llm_status()
    if not status["configured"]:
        raise RuntimeError("LLM no configurado")
    system = (
        "Eres el Report Agent de QUANTUM. Redacta en español un informe breve usando SOLO la evidencia "
        "JSON aportada. No inventes cifras, fechas ni fuentes. Cita fuente y fecha de cada dato. "
        "Distingue correlación de causalidad y lista limitaciones. Si algo no está en la evidencia, dilo."
    )
    user = f"Pregunta: {question}\n\nEvidencia verificada:\n{json.dumps(evidence, ensure_ascii=False, default=str)[:12000]}"
    if status["provider"] == "openai":
        r = httpx.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {OPENAI_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": OPENAI_MODEL,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                "temperature": 0.2,
            },
            timeout=60,
        )
        r.raise_for_status()
        return r.json()["choices"][0]["message"]["content"]
    r = httpx.post(
        "https://api.anthropic.com/v1/messages",
        headers={
            "x-api-key": ANTHROPIC_API_KEY,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        },
        json={
            "model": ANTHROPIC_MODEL,
            "max_tokens": 1500,
            "system": system,
            "messages": [{"2": "role", "role": "user", "content": user}]
            if False
            else [{"role": "user", "content": user}],
        },
        timeout=60,
    )
    r.raise_for_status()
    return "".join(b.get("text", "") for b in r.json().get("content", []))


def investigate(question: str) -> dict:
    q = question.strip()
    if len(q) < 8:
        raise ValueError(
            "Pregunta demasiado breve; formula una investigación concreta."
        )
    stages = {}
    tickers = _detect_tickers(q)
    stages["research_agent"] = {
        "tickers_detected": tickers,
        "plan": [
            "1. Identificar activo/indicadores implicados en la pregunta.",
            "2. Descargar series históricas reales (Yahoo/FRED/World Bank) con fuente y fecha.",
            "3. Calcular estadística descriptiva y correlaciones con código (no estimaciones del LLM).",
            "4. Verificar muestra, fechas y huecos antes de concluir.",
            "5. Redactar informe con metodología, limitaciones y fuentes.",
        ],
    }
    evidence = {"question": q}
    errors = []

    # DATA ANALYST + QUANT: por cada ticker, summary + retornos
    data_stage, quant_stage = {}, {}
    for t in tickers:
        try:
            res = market_conn.fetch_chart(t, "5y", "1d")
            df = add_indicators(market_conn.bars_dataframe(res))
            data_stage[t] = {
                "summary": summarize(df),
                "source": res["source"],
                "meta": res["meta"],
            }
            rets = df["close"].pct_change()
            quant_stage[t] = describe_returns(rets.set_axis(pd.to_datetime(df["date"])))
        except Exception as e:
            errors.append(f"{t}: {e}")
    stages["data_analyst"] = data_stage
    stages["quant_agent"] = quant_stage
    evidence["market"] = data_stage
    evidence["quant_stats"] = {
        k: {kk: vv for kk, vv in v.items() if kk != "anomaly_dates"}
        for k, v in quant_stage.items()
    }

    # ECONOMIST: si la pregunta habla de tipos/inflación, correlaciona FEDFUNDS (mensual)
    eco = {}
    ql = q.lower()
    if any(
        w in ql
        for w in ("tipo", "interés", "interes", "inflaci", "fed", "bce", "recesi")
    ):
        try:
            fred = macro_conn.fetch_fred("FEDFUNDS", "2015-01-01")
            obs = fred["observations"][-60:]
            eco["fedfunds_recent"] = {
                "source": fred["source"],
                "last_observations": obs[-6:],
            }
            stages["economist_agent"] = eco
            evidence["macro"] = eco
        except Exception as e:
            errors.append(f"FRED: {e}")
    else:
        stages["economist_agent"] = {
            "note": "La pregunta no invoca variables macro concretas; no se fuerza contexto."
        }

    # Correlación entre primer ticker y SP500 si hay 1 ticker (retornos diarios alineados)
    if len(tickers) == 1:
        try:
            a = market_conn.fetch_chart(tickers[0], "5y", "1d")
            b = market_conn.fetch_chart("^GSPC", "5y", "1d")
            da = market_conn.bars_dataframe(a).set_index("date")["close"].pct_change()
            db_ = market_conn.bars_dataframe(b).set_index("date")["close"].pct_change()
            corr = correlation_pair(da, db_)
            stages["quant_agent"]["correlation_vs_sp500"] = corr
            evidence["correlation_vs_sp500"] = corr
        except Exception as e:
            errors.append(f"correlación: {e}")

    # VERIFIER
    warnings = []
    for t, s in data_stage.items():
        if s["summary"]["sessions"] < 60:
            warnings.append(
                f"{t}: muestra corta ({s['summary']['sessions']} sesiones)."
            )
    if errors:
        warnings.append("Errores de datos: " + " | ".join(errors))
    stages["verifier_agent"] = {
        "checks": [
            "Fuente y fecha registradas por serie",
            "Sin relleno de huecos: lo no obtenido se reporta como error",
        ],
        "warnings": warnings,
        "llm_status": llm_status(),
    }

    # REPORT
    llm_text, llm_error = None, None
    try:
        llm_text = _call_llm(evidence, q)
    except Exception as e:
        llm_error = str(e)[:300]
    stages["report_agent"] = {
        "llm_used": llm_text is not None,
        "llm_error": llm_error if not llm_text else None,
    }

    now = datetime.now(timezone.utc).isoformat()
    return {
        "question": q,
        "generated_at": now,
        "stages": stages,
        "evidence": evidence,
        "llm_synthesis": llm_text,
        "deterministic_summary": _deterministic_text(q, stages),
        "disclaimer": "Investigación asistida con datos históricos reales. Asociación ≠ causalidad. No es asesoramiento financiero.",
    }


def _fmt_num(v, digits=2) -> str:
    if v is None:
        return "—"
    try:
        return f"{float(v):,.{digits}f}"
    except Exception:
        return str(v)


def _deterministic_text(q: str, stages: dict) -> str:
    lines = [f"Investigación: {q}", ""]
    for t, s in stages.get("data_analyst", {}).items():
        sm = s["summary"]
        lines.append(
            f"- {t} ({s['source']}): último cierre {_fmt_num(sm['last'])} el {sm['last_date']}; "
            f"variación 1m {_fmt_num(sm['change_1m_pct'])}% · 1y {_fmt_num(sm['change_1y_pct'])}% · "
            f"volatilidad anualizada {_fmt_num(sm['volatility_ann_pct'])}% · RSI14 {_fmt_num(sm['rsi14'], 1)} "
            f"(n={sm['sessions']} sesiones, {sm['first_date']}→{sm['last_date']})."
        )
    corr = stages.get("quant_agent", {}).get("correlation_vs_sp500")
    if corr and "pearson_r" in corr:
        lines.append(
            f"- Correlación de retornos diarios vs S&P 500: Pearson r={_fmt_num(corr['pearson_r'], 3)} (p={_fmt_num(corr['pearson_p'], 3)}, n={corr['n']}). Asociación, no causalidad."
        )
    eco = stages.get("economist_agent", {})
    if "fedfunds_recent" in eco:
        last = eco["fedfunds_recent"]["last_observations"]
        if last:
            lines.append(
                f"- FEDFUNDS (FRED): último dato {last[-1]['value']} en {last[-1]['date']}."
            )
    lines.append(
        "- Verificación: "
        + (
            "; ".join(stages["verifier_agent"]["warnings"])
            or "sin incidencias en fuentes/muestras."
        )
    )
    lines.append(
        "- Limitación general: correlaciones históricas no demuestran causalidad ni predicen el futuro."
    )
    return "\n".join(lines)
