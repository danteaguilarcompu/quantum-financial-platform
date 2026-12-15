"""Backtesting sin look-ahead: la señal se calcula con datos hasta t y la posición
se aplica al retorno t→t+1 (shift(1)). Costes y deslizamiento en cada cambio.
Split train/test por fecha: las métricas se reportan separadas; no hay ajuste
de parámetros sobre el test dentro de este módulo."""

import numpy as np
import pandas as pd


def _rsi(close: pd.Series, period: int = 14) -> pd.Series:
    d = close.diff()
    gain = d.clip(lower=0).ewm(alpha=1 / period, adjust=False).mean()
    loss = (-d.clip(upper=0)).ewm(alpha=1 / period, adjust=False).mean()
    return 100 - (100 / (1 + gain / loss.replace(0, np.nan)))


def build_position(df: pd.DataFrame, strategy: str, params: dict) -> pd.Series:
    close = pd.to_numeric(df["close"], errors="coerce")
    if strategy == "buy_hold":
        sig = pd.Series(1.0, index=df.index)
    elif strategy == "sma_cross":
        fast = int(params.get("fast", 20))
        slow = int(params.get("slow", 50))
        sig = (close.rolling(fast).mean() > close.rolling(slow).mean()).astype(float)
    elif strategy == "rsi_reversion":
        period = int(params.get("period", 14))
        lo = float(params.get("oversold", 30))
        rsi = _rsi(close, period)
        sig = (rsi < lo).astype(float)
        # salir cuando RSI supera 55 (histéresis simple, causal)
        state, out = 0.0, []
        for v in rsi.fillna(50):
            if state == 0 and v < lo:
                state = 1.0
            elif state == 1 and v > 55:
                state = 0.0
            out.append(state)
        sig = pd.Series(out, index=df.index)
    elif strategy == "momentum":
        lookback = int(params.get("lookback", 60))
        sig = (close.pct_change(lookback) > 0).astype(float)
    else:
        raise ValueError(f"Estrategia no soportada: {strategy}")
    return sig.shift(1).fillna(0.0)  # <- clave anti look-ahead


def _metrics(dates, strat_ret, pos, bench_ret):
    r = pd.Series(strat_ret).dropna()
    if len(r) < 10:
        return {"warning": "Segmento insuficiente."}
    equity = (1 + r).cumprod()
    years = max(len(r) / 252, 1e-9)
    ann_ret = float(equity.iloc[-1] ** (1 / years) - 1)
    vol = float(r.std() * np.sqrt(252))
    rf_daily = 0.0
    sharpe = (
        float((r.mean() - rf_daily) / r.std() * np.sqrt(252)) if r.std() > 0 else None
    )
    downside = r[r < 0]
    sortino = (
        float(r.mean() / downside.std() * np.sqrt(252))
        if len(downside) > 2 and downside.std() > 0
        else None
    )
    dd = equity / equity.cummax() - 1
    # benchmark buy&hold sobre el mismo segmento
    bench = (1 + pd.Series(bench_ret).fillna(0).reindex(r.index)).cumprod()
    return {
        "sessions": int(len(r)),
        "start": str(list(dates)[0])[:10],
        "end": str(list(dates)[-1])[:10],
        "total_return_pct": round(float(equity.iloc[-1] - 1) * 100, 2),
        "benchmark_total_pct": round(float(bench.iloc[-1] - 1) * 100, 2),
        "ann_return_pct": round(ann_ret * 100, 2),
        "ann_vol_pct": round(vol * 100, 2),
        "max_drawdown_pct": round(float(dd.min()) * 100, 2),
        "sharpe_rf0": round(sharpe, 3) if sharpe is not None else None,
        "sortino_rf0": round(sortino, 3) if sortino is not None else None,
        "exposure_pct": round(float(pd.Series(pos).reindex(r.index).mean()) * 100, 1),
        "worst_period": "ver curva de capital (abajo)",
    }


def run_backtest(
    df: pd.DataFrame,
    strategy: str,
    params: dict,
    fee_bps: float = 10,
    slippage_bps: float = 5,
    test_start: str | None = None,
) -> dict:
    d = df.copy().reset_index(drop=True)
    close = pd.to_numeric(d["close"], errors="coerce")
    pos = build_position(d, strategy, params)
    ret = close.pct_change().fillna(0)
    turnover = pos.diff().abs().fillna(pos.abs())
    cost = turnover * (fee_bps + slippage_bps) / 10000.0
    strat_ret = pos * ret - cost
    equity = (1 + strat_ret).cumprod()
    bench_equity = (1 + ret).cumprod()
    changes = pos.diff().fillna(0) != 0
    trades = int(changes.sum())
    wins = (
        float((strat_ret[pos.shift(fill_value=0) > 0] > 0).mean() * 100)
        if (pos > 0).any()
        else None
    )

    sample_step = max(len(d) // 250, 1)
    curve = {
        "dates": [str(x)[:10] for x in d["date"].iloc[::sample_step]],
        "equity": [round(float(v), 4) for v in equity.iloc[::sample_step]],
        "benchmark": [round(float(v), 4) for v in bench_equity.iloc[::sample_step]],
    }

    out = {
        "strategy": strategy,
        "params": params,
        "costs": {"fee_bps": fee_bps, "slippage_bps": slippage_bps},
        "n_trades_position_changes": trades,
        "win_rate_exposed_days_pct": round(wins, 1) if wins is not None else None,
        "full": _metrics(d["date"], strat_ret, pos, ret),
        "curve": curve,
        "method": "Señal en t aplicada a t+1 (shift 1). Sin ajuste sobre test. RF=0 en Sharpe/Sortino (declarado).",
        "limitations": [
            "Sin dividendos/ajustes por splits más allá del cierre publicado por la fuente.",
            "Sin survivorship-bias controlable en datos de un solo símbolo actual.",
            "Resultados históricos no garantizan resultados futuros.",
        ],
    }
    if test_start:
        mask_test = pd.to_datetime(d["date"]) >= pd.to_datetime(test_start)
        out["train"] = _metrics(
            d.loc[~mask_test, "date"],
            strat_ret[~mask_test],
            pos[~mask_test],
            ret[~mask_test],
        )
        out["test"] = _metrics(
            d.loc[mask_test, "date"],
            strat_ret[mask_test],
            pos[mask_test],
            ret[mask_test],
        )
        out["test_start"] = test_start
    return out
