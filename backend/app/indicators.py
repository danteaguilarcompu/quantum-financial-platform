"""Indicadores técnicos puros (pandas). Sin I/O: testeables sin red."""

import numpy as np
import pandas as pd


def _num(s: pd.Series) -> pd.Series:
    return pd.to_numeric(s, errors="coerce")


def add_indicators(df: pd.DataFrame) -> pd.DataFrame:
    d = df.copy()
    close, high, low, vol = (
        _num(d["close"]),
        _num(d["high"]),
        _num(d["low"]),
        _num(d.get("volume", pd.Series(np.nan, index=d.index))),
    )
    d["sma20"] = close.rolling(20).mean()
    d["sma50"] = close.rolling(50).mean()
    d["ema12"] = close.ewm(span=12, adjust=False).mean()
    d["ema26"] = close.ewm(span=26, adjust=False).mean()
    d["macd"] = d["ema12"] - d["ema26"]
    d["macd_signal"] = d["macd"].ewm(span=9, adjust=False).mean()
    d["macd_hist"] = d["macd"] - d["macd_signal"]
    # RSI Wilder
    delta = close.diff()
    gain = delta.clip(lower=0).ewm(alpha=1 / 14, adjust=False).mean()
    loss = (-delta.clip(upper=0)).ewm(alpha=1 / 14, adjust=False).mean()
    d["rsi"] = 100 - (100 / (1 + gain / loss.replace(0, np.nan)))
    # Bollinger
    mid = close.rolling(20).mean()
    sd = close.rolling(20).std()
    d["boll_mid"], d["boll_up"], d["boll_low"] = mid, mid + 2 * sd, mid - 2 * sd
    # Volatilidad anualizada (retornos diarios) y ATR%
    ret = close.pct_change()
    d["vol20"] = ret.rolling(20).std() * np.sqrt(252) * 100
    tr = pd.concat(
        [high - low, (high - close.shift()).abs(), (low - close.shift()).abs()], axis=1
    ).max(axis=1)
    d["atr"] = tr.rolling(14).mean()
    d["ret_pct"] = ret * 100
    return d


def variation(close: pd.Series, sessions: int):
    if close is None or len(close) <= sessions:
        return None
    prev = close.iloc[-1 - sessions]
    if pd.isna(prev) or prev == 0:
        return None
    return float((close.iloc[-1] / prev - 1) * 100)


def summarize(df: pd.DataFrame) -> dict:
    close = _num(df["close"])
    last = float(close.iloc[-1])
    return {
        "last": last,
        "change_1d_pct": variation(close, 1),
        "change_1w_pct": variation(close, 5),
        "change_1m_pct": variation(close, 21),
        "change_3m_pct": variation(close, 63),
        "change_1y_pct": variation(close, 252),
        "high_period": float(_num(df["high"]).max()),
        "low_period": float(_num(df["low"]).min()),
        "first_date": str(df["date"].iloc[0]),
        "last_date": str(df["date"].iloc[-1]),
        "sessions": int(len(df)),
        "avg_volume_20": float(_num(df["volume"]).tail(20).mean())
        if "volume" in df
        else None,
        "volatility_ann_pct": float(_num(df["vol20"]).iloc[-1])
        if "vol20" in df and pd.notna(_num(df["vol20"]).iloc[-1])
        else None,
        "rsi14": float(_num(df["rsi"]).iloc[-1])
        if "rsi" in df and pd.notna(_num(df["rsi"]).iloc[-1])
        else None,
    }


def clean_list(series, digits=4):
    out = []
    for v in series:
        out.append(
            None
            if v is None or (isinstance(v, float) and (np.isnan(v) or np.isinf(v)))
            else round(float(v), digits)
        )
    return out
