"""Escenarios: modelo lineal transparente con elasticidades aportadas/editables
por el usuario. El backend NO inventa coeficientes econométricos: llegan en la
petición, se devuelven en la salida y quedan en el informe."""

import numpy as np


def run_scenario(
    base_value: float, variables: list, sims: int = 5000, seed: int = 42
) -> dict:
    """variables: [{name, shock_pct (media), std_pct, elasticity}]
    Impacto% = Σ elasticidad_i × shock_i(%)  (aproximación lineal declarada)."""
    rng = np.random.default_rng(seed)
    names = [v["name"] for v in variables]
    shocks = (
        np.column_stack(
            [
                rng.normal(v.get("shock_pct", 0.0), v.get("std_pct", 0.0), size=sims)
                for v in variables
            ]
        )
        if variables
        else np.zeros((sims, 0))
    )
    elast = np.array([v.get("elasticity", 0.0) for v in variables], dtype=float)
    impact = shocks @ elast if variables else np.zeros(sims)
    final = base_value * (1 + impact / 100.0)
    pct = np.percentile(final, [5, 25, 50, 75, 95])
    # Sensibilidad determinista: ±1σ por variable manteniendo el resto en su media
    sens = []
    for i, v in enumerate(variables):
        delta = v.get("std_pct", 0) * v.get("elasticity", 0)
        sens.append(
            {
                "variable": v["name"],
                "elasticity": v.get("elasticity", 0),
                "shock_mean_pct": v.get("shock_pct", 0),
                "shock_std_pct": v.get("std_pct", 0),
                "impact_of_+1sd_pct": round(float(delta), 3),
            }
        )
    sens.sort(key=lambda s: -abs(s["impact_of_+1sd_pct"]))
    return {
        "base_value": base_value,
        "variables": names,
        "assumptions_declared": variables,
        "formula": "Impacto% = Σ elasticidad_i × shock_i ; Valor = base × (1 + Impacto/100)",
        "distribution": {
            "p5": round(float(pct[0]), 4),
            "p25": round(float(pct[1]), 4),
            "p50": round(float(pct[2]), 4),
            "p75": round(float(pct[3]), 4),
            "p95": round(float(pct[4]), 4),
            "prob_below_base_pct": round(float((final < base_value).mean() * 100), 1),
            "mean": round(float(final.mean()), 4),
            "std": round(float(final.std()), 4),
        },
        "sensitivity_tornado": sens,
        "sims": sims,
        "seed": seed,
        "limitations": [
            "Modelo lineal local: inválido para shocks grandes o interacciones no modeladas.",
            "Las elasticidades son hipótesis del usuario, no estimaciones econométricas contrastadas.",
            "Escenarios condicionados por el modelo; no son predicciones.",
        ],
    }
