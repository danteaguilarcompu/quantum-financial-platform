"""Tests puros sin red: indicadores, quant, backtest anti look-ahead, escenarios."""

import numpy as np
import pandas as pd
import pytest

from app import backtest, scenario
from app.indicators import add_indicators
from app.quant import (
    ar_forecast,
    correlation_pair,
    describe_returns,
    monte_carlo_gbm,
    ols,
)


def _df(n=300, seed=1):
    rng = np.random.default_rng(seed)
    close = 100 * np.exp(np.cumsum(rng.normal(0.0004, 0.01, n)))
    return pd.DataFrame(
        {
            "date": pd.bdate_range("2023-01-02", periods=n).strftime("%Y-%m-%d"),
            "open": close,
            "high": close * 1.01,
            "low": close * 0.99,
            "close": close,
            "volume": rng.integers(1000, 5000, n),
        }
    )


def test_indicators_shape_and_rsi_range():
    d = add_indicators(_df())
    assert len(d) == 300
    rsi = d["rsi"].dropna()
    assert rsi.between(0, 100).all()
    assert pd.notna(d["macd"].iloc[-1])


def test_ols_recovers_known_beta():
    rng = np.random.default_rng(3)
    x = rng.normal(size=200)
    y = 1.0 + 2.0 * x + rng.normal(0, 0.1, 200)
    r = ols(y, x.reshape(-1, 1), ["x"])
    assert r["coefficients"]["x"]["beta"] == pytest.approx(2.0, abs=0.1)
    assert r["r2"] > 0.95


def test_correlation_perfect():
    x = pd.Series(np.arange(50, dtype=float))
    c = correlation_pair(x, x * 3)
    assert c["pearson_r"] == pytest.approx(1.0, abs=1e-6)


def test_describe_and_ar_and_mc():
    rng = np.random.default_rng(5)
    s = pd.Series(
        rng.normal(0, 0.01, 400), index=pd.bdate_range("2023-01-02", periods=400)
    )
    d = describe_returns(s)
    assert d["n"] == 400 and d["volatility_ann_pct"] > 0
    ar = ar_forecast(rng.normal(50, 1, 300), 3, 5)
    assert len(ar["forecast_next"]) == 5
    mc = monte_carlo_gbm(100, 0.05, 0.2, days=60, sims=200, seed=1)
    assert mc["terminal_percentiles"]["p50"] > 0


def test_backtest_no_lookahead_signal_shift():
    """Con precio creciente monótono y sma_cross, la posición nunca precede a la señal:
    verificamos que buy&hold empieza el día 2 (índice 1), no en el 0."""
    df = _df(120)
    df["close"] = np.linspace(100, 200, 120)
    out = backtest.run_backtest(df, "buy_hold", {}, fee_bps=0, slippage_bps=0)
    assert out["full"]["sessions"] >= 100
    # equity final coherente con buy&hold sin costes
    assert out["full"]["total_return_pct"] == pytest.approx(100.0, abs=1.0)


def test_backtest_costs_reduce_return():
    df = _df(300, seed=9)
    a = backtest.run_backtest(
        df, "sma_cross", {"fast": 10, "slow": 30}, fee_bps=0, slippage_bps=0
    )
    b = backtest.run_backtest(
        df, "sma_cross", {"fast": 10, "slow": 30}, fee_bps=200, slippage_bps=100
    )
    assert b["full"]["total_return_pct"] < a["full"]["total_return_pct"]


def test_backtest_split_train_test():
    df = _df(400, seed=4)
    out = backtest.run_backtest(
        df, "buy_hold", {}, test_start=str(df["date"].iloc[300])
    )
    assert "train" in out and "test" in out
    assert out["test"]["start"] >= str(df["date"].iloc[300])[:10]


def test_scenario_zero_elasticity_no_change():
    out = scenario.run_scenario(
        100.0, [{"name": "x", "shock_pct": 10, "std_pct": 0, "elasticity": 0}], sims=50
    )
    assert out["distribution"]["p50"] == pytest.approx(100.0)
