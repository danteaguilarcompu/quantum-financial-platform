# QUANTUM — Arquitectura

## Decisión principal
Monolito modular local: **FastAPI (Python 3.12)** + **React/TypeScript/Vite** + **SQLite**.
Motivo: corre en el hardware de referencia (i5, 16 GB, sin GPU), un solo proceso de
backend, cero infraestructura. PostgreSQL queda como evolución documentada si aparece
multiusuario; SQLite con caché JSON es suficiente para series históricas locales.

## Principios no negotiables
1. **Datos reales o error explícito.** Ningún módulo rellena huecos con valores inventados.
   Cada respuesta lleva `source`, `fetched_at`, fechas y aviso de retraso cuando aplica.
2. **Cálculos verificables en backend** (pandas/NumPy/SciPy). La IA nunca estima cifras:
   solo sintetiza evidencia ya calculada. Sin LLM, toda la plataforma sigue funcionando.
3. **Conectores intercambiables** por dominio (market/macro/company/news), con caché,
   timeouts, registro de fallos (`fetch_log`) y degradación a caché obsoleta marcada.

## Fuentes verificadas en directo (2026-12-15)
| Fuente | Uso | Clave | Estado verificado |
|---|---|---|---|
| Yahoo Finance chart/search API | OHLCV, metadatos, búsqueda | No | 200 OK. **No oficial y con retraso**: se etiqueta en UI/ficha. |
| Stooq CSV | Respaldo histórico pretendido | No | Devuelve muro anti-bot (JS challenge). Conector presente, falla con error claro. |
| World Bank API v2 | PIB, inflación, desempleo, población… | No | 200 OK (países ISO2 en endpoint de indicador). |
| FRED fredgraph.csv | Series mensuales EEUU (Fed funds, CPI, DGS10, SP500…) | No (CSV público) | 200 OK. Alternativa documentada a la API oficial con clave. |
| SEC EDGAR | Tickers, companyfacts XBRL | No (User-Agent) | 200 OK en www.sec.gov/files/company_tickers.json |
| RSS (BCE, Fed, Google News RSS) | Noticias | No | Parseo XML propio, sin dependencias extra. |

Pendientes honestos: INE España (requiere códigos de series Tempus concretos; mientras
tanto España se sirve desde World Bank anual + FRED donde existe serie equivalente),
ECB Data Portal (DSD requiere clave completa de 7 dimensiones; se usa BCE RSS y FRED
para tipos USA; la eurozona anual viene de World Bank).

## Módulos backend
- `app/connectors/` market (Yahoo+Stooq), macro (WorldBank+FRED), company (SEC), news (RSS)
- `app/indicators.py` RSI, MACD, Bollinger, SMA/EMA, volatilidad, drawdown
- `app/quant.py` estadística, OLS/múltiple, PCA, k-means propio, AR(p), Monte Carlo GBM,
  volatilidad EWMA, anomalías, autocorrelación
- `app/backtest.py` motor sin look-ahead (señal en t, ejecución t+1), costes/deslizamiento,
  split train/test, Sharpe/Sortino/maxDD
- `app/scenario.py` sensibilidad + Monte Carlo con elasticidades **editables del usuario**
- `app/ai.py` pipeline determinista multi-etapa (Research→Data→Quant→Economist→Verifier→
  Report) + LLM opcional (OpenAI/Anthropic por env) que solo redacta sobre evidencia
- `app/db.py` SQLite: caché, fetch_log, carteras, operaciones, alertas, informes

## Seguridad
Claves solo en variables de entorno del backend; el frontend nunca las ve.
Settings expone únicamente booleanos "configurado sí/no". Sin brokers ni dinero real.
