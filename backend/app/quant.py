"""Modelos cuantitativos puros (NumPy/SciPy). Devuelven parámetros, métricas y
limitaciones. Nada se presenta como certeza sobre el futuro."""

import numpy as np
import pandas as pd
from scipy import stats


def clean(x):
    x = float(x)
    return None if (np.isnan(x) or np.isinf(x)) else round(x, 6)


def describe_returns(returns: pd.Series, label: str = "retornos diarios") -> dict:
    r = pd.to_numeric(returns, errors="coerce").dropna()
    if len(r) < 10:
        return {
            "label": label,
            "n": int(len(r)),
            "warning": "Muestra insuficiente (<10).",
        }
    ann_vol = float(r.std() * np.sqrt(252) * 100)
    skew, kurt = float(r.skew()), float(r.kurtosis())
    try:
        sh_p = float(stats.shapiro(r.sample(min(len(r), 500), random_state=7)).pvalue)
    except Exception:
        sh_p = None
    # Autocorrelación lag 1..5
    ac = (
        {str(l): clean(r.autocorr(l)) for l in range(1, 6)}
        if hasattr(r, "autocorr")
        else {}
    )
    # VaR histórico 95/99 (pérdida positiva en %)
    var95 = float(-r.quantile(0.05) * 100)
    var99 = float(-r.quantile(0.01) * 100)
    # Anomalías: |z| > 3 sobre retornos
    z = (r - r.mean()) / (r.std() or 1)
    anom = r[np.abs(z) > 3]
    return {
        "label": label,
        "n": int(len(r)),
        "mean_pct": clean(r.mean() * 100),
        "median_pct": clean(r.median() * 100),
        "std_pct": clean(r.std() * 100),
        "volatility_ann_pct": clean(ann_vol),
        "min_pct": clean(r.min() * 100),
        "max_pct": clean(r.max() * 100),
        "skewness": clean(skew),
        "excess_kurtosis": clean(kurt),
        "shapiro_p": clean(sh_p) if sh_p is not None else None,
        "var95_hist_pct": clean(var95),
        "var99_hist_pct": clean(var99),
        "autocorrelation": ac,
        "anomalies_z3": int(len(anom)),
        "anomaly_dates": [str(d)[:10] for d in list(anom.index)[:20]],
        "quantiles_pct": {
            str(q): clean(r.quantile(q) * 100)
            for q in (0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99)
        },
        "limitations": [
            "Retornos pasados no predicen futuros.",
            "VaR histórico asume que el pasado reciente representa el futuro.",
            "Shapiro sobre submuestra aleatoria (semilla fija) para n grande.",
        ],
    }


def ols(y: np.ndarray, X: np.ndarray, names: list) -> dict:
    """OLS con errores estándar clásicos y p-valores t."""
    y = np.asarray(y, dtype=float)
    X = np.asarray(X, dtype=float)
    if X.ndim == 1:
        X = X.reshape(-1, 1)
    X1 = np.column_stack([np.ones(len(y)), X])
    beta, *_ = np.linalg.lstsq(X1, y, rcond=None)
    resid = y - X1 @ beta
    dof = max(len(y) - X1.shape[1], 1)
    s2 = float(resid @ resid) / dof
    cov = s2 * np.linalg.pinv(X1.T @ X1)
    se = np.sqrt(np.diag(cov))
    t = beta / np.where(se == 0, np.nan, se)
    p = 2 * (1 - stats.t.cdf(np.abs(t), dof))
    ss_tot = float(((y - y.mean()) ** 2).sum())
    r2 = 1 - float(resid @ resid) / ss_tot if ss_tot else 0.0
    adj_r2 = 1 - (1 - r2) * (len(y) - 1) / dof
    return {
        "n": int(len(y)),
        "coefficients": {
            n: {"beta": clean(b), "se": clean(s), "t": clean(tt), "p": clean(pp)}
            for n, b, s, tt, pp in zip(["intercept"] + names, beta, se, t, p)
        },
        "r2": clean(r2),
        "adj_r2": clean(adj_r2),
        "resid_std": clean(np.sqrt(s2)),
        "limitations": [
            "Correlación no implica causalidad.",
            "Errores estándar clásicos: asumir homocedasticidad puede subestimar incertidumbre.",
            "No usar para predecir sin validación fuera de muestra.",
        ],
    }


def correlation_pair(x: pd.Series, y: pd.Series) -> dict:
    df = pd.concat(
        [pd.to_numeric(x, errors="coerce"), pd.to_numeric(y, errors="coerce")], axis=1
    ).dropna()
    if len(df) < 10:
        return {
            "n": int(len(df)),
            "warning": "Observaciones comunes insuficientes (<10).",
        }
    a, b = df.iloc[:, 0], df.iloc[:, 1]
    r_pearson, p_pearson = stats.pearsonr(a, b)
    r_spearman, p_spearman = stats.spearmanr(a, b)
    reg = ols(b.to_numpy(), a.to_numpy().reshape(-1, 1), ["x"])
    return {
        "n": int(len(df)),
        "pearson_r": clean(r_pearson),
        "pearson_p": clean(p_pearson),
        "spearman_rho": clean(r_spearman),
        "spearman_p": clean(p_spearman),
        "regression_y_on_x": reg,
        "causality_note": "Asociación estadística. No demuestra causalidad (30/70: confusores y causalidad inversa posibles).",
    }


def pca_analysis(df: pd.DataFrame, n_components: int = 3) -> dict:
    X = df.dropna()
    if len(X) < 20 or X.shape[1] < 2:
        return {"warning": "Se necesitan ≥20 filas y ≥2 columnas sin nulos."}
    Z = (X - X.mean()) / X.std(ddof=1).replace(0, np.nan)
    Z = Z.dropna(axis=1)
    U, S, Vt = np.linalg.svd(Z.to_numpy(), full_matrices=False)
    var = (S**2) / (len(Z) - 1)
    ratio = var / var.sum()
    k = min(n_components, Z.shape[1])
    comps = []
    for i in range(k):
        comps.append(
            {
                "component": f"PC{i + 1}",
                "variance_share": clean(ratio[i]),
                "loadings": {c: clean(v) for c, v in zip(Z.columns, Vt[i])},
            }
        )
    return {
        "n": int(len(Z)),
        "variables": list(Z.columns),
        "components": comps,
        "cumulative_variance": clean(ratio[:k].sum()),
        "limitations": [
            "PCA sobre retornos estandarizados de la muestra indicada.",
            "PCs no tienen interpretación causal automática.",
        ],
    }


def kmeans_analysis(
    values: np.ndarray, k: int = 3, seed: int = 7, max_iter: int = 100
) -> dict:
    x = np.asarray(values, dtype=float).reshape(-1, 1)
    x = x[~np.isnan(x)]
    if len(x) < k * 3:
        return {"warning": "Muestra insuficiente para k-means."}
    rng = np.random.default_rng(seed)
    centers = x[rng.choice(len(x), size=k, replace=False)].copy()
    labels = np.zeros(len(x), dtype=int)
    for _ in range(max_iter):
        dists = np.abs(x - centers.T)
        new = dists.argmin(axis=1)
        if np.array_equal(new, labels):
            break
        labels = new
        for j in range(k):
            if (labels == j).any():
                centers[j] = x[labels == j].mean()
    clusters = []
    for j in range(k):
        members = x[labels == j].ravel()
        clusters.append(
            {
                "cluster": j,
                "n": int(len(members)),
                "center": clean(centers[j][0]),
                "min": clean(members.min()) if len(members) else None,
                "max": clean(members.max()) if len(members) else None,
            }
        )
    inertia = float(((x.ravel() - centers[labels].ravel()) ** 2).sum())
    return {
        "k": k,
        "seed": seed,
        "inertia": clean(inertia),
        "clusters": clusters,
        "limitations": [
            "Clusters descriptivos (1D). Sensibles a outliers y a la semilla.",
            "No son regímenes causales verificados.",
        ],
    }


def ar_forecast(series: np.ndarray, p_order: int = 5, horizon: int = 10) -> dict:
    y = np.asarray(series, dtype=float)
    y = y[~np.isnan(y)]
    if len(y) < p_order * 10:
        return {"warning": "Serie insuficiente para AR(p)."}
    # Matriz AR(p) por mínimos cuadrados
    X, target = [], []
    for i in range(p_order, len(y)):
        X.append(y[i - p_order : i][::-1])
        target.append(y[i])
    res = ols(np.array(target), np.array(X), [f"lag{i + 1}" for i in range(p_order)])
    coefs = [res["coefficients"][f"lag{i + 1}"]["beta"] or 0.0 for i in range(p_order)]
    intercept = res["coefficients"]["intercept"]["beta"] or 0.0
    hist = list(y[-p_order:][::-1])
    fc = []
    for _ in range(horizon):
        nxt = intercept + sum(c * v for c, v in zip(coefs, hist))
        fc.append(clean(nxt))
        hist = [nxt] + hist[:-1]
    return {
        "model": f"AR({p_order}) por OLS",
        "in_sample": res,
        "forecast_next": fc,
        "limitations": [
            "Pronóstico incondicional de un modelo lineal; intervalos no incluidos por diseño conservador.",
            "Validar fuera de muestra antes de cualquier uso.",
        ],
    }


def monte_carlo_gbm(
    last_price: float,
    mu: float,
    sigma: float,
    days: int = 252,
    sims: int = 2000,
    seed: int = 42,
) -> dict:
    rng = np.random.default_rng(seed)
    dt = 1 / 252
    drift = (mu - 0.5 * sigma**2) * dt
    shocks = rng.normal(0, sigma * np.sqrt(dt), size=(sims, days))
    paths = last_price * np.exp(np.cumsum(drift + shocks, axis=1))
    terminal = paths[:, -1]
    pct = np.percentile(terminal, [5, 25, 50, 75, 95])
    return {
        "assumptions": {
            "model": "Movimiento browniano geométrico (retornos lognormales iid)",
            "mu_annual": clean(mu),
            "sigma_annual": clean(sigma),
            "days": days,
            "sims": sims,
            "seed": seed,
        },
        "terminal_percentiles": {
            "p5": clean(pct[0]),
            "p25": clean(pct[1]),
            "p50": clean(pct[2]),
            "p75": clean(pct[3]),
            "p95": clean(pct[4]),
        },
        "prob_loss_pct": clean(float((terminal < last_price).mean() * 100)),
        "expected_terminal": clean(float(terminal.mean())),
        "sample_paths": [
            [clean(v) for v in paths[i, :: max(days // 40, 1)]]
            for i in range(min(5, sims))
        ],
        "limitations": [
            "GBM ignora colas pesadas, saltos y cambios de régimen.",
            "mu/sigma estimados del histórico indicado: no son parámetros verdaderos del futuro.",
        ],
    }


def ewma_volatility(returns: pd.Series, lam: float = 0.94) -> dict:
    r = pd.to_numeric(returns, errors="coerce").dropna()
    if len(r) < 30:
        return {"warning": "Se requieren ≥30 retornos."}
    var = np.zeros(len(r))
    var[0] = r.iloc[0] ** 2
    for i in range(1, len(r)):
        var[i] = lam * var[i - 1] + (1 - lam) * r.iloc[i] ** 2
    vol_ann = np.sqrt(var) * np.sqrt(252) * 100
    return {
        "lambda": lam,
        "n": int(len(r)),
        "vol_ann_first_pct": clean(vol_ann[20])
        if len(vol_ann) > 20
        else clean(vol_ann[0]),
        "vol_ann_last_pct": clean(vol_ann[-1]),
        "vol_ann_max_pct": clean(vol_ann.max()),
        "series_dates": [str(d)[:10] for d in r.index[:: max(len(r) // 120, 1)]],
        "series_vol_pct": [clean(v) for v in vol_ann[:: max(len(r) // 120, 1)]],
        "limitations": [
            "EWMA (RiskMetrics) es un suavizado descriptivo, no un GARCH estimado por MLE.",
            "λ=0,94 es convención RiskMetrics para datos diarios.",
        ],
    }
