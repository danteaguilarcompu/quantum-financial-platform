# QUANTUM — Financial Intelligence & Quantitative Research Platform

Laboratorio local de investigación financiera/económica. Datos reales, cálculos
verificables en backend, IA opcional que nunca inventa cifras.

## Arranque (Windows, Python 3.12 + Node)
```powershell
# Backend (terminal 1)
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# Frontend (terminal 2)
cd frontend
npm install
npm run dev        # http://127.0.0.1:5173
```
Alternativa todo-en-uno: `powershell -ExecutionPolicy Bypass -File .\run.ps1`

### Dirección de acceso personalizada (URL/puerto)
Por defecto QUANTUM vive en `http://127.0.0.1:5173` (frontend) y `http://127.0.0.1:8000` (API).
Puedes cambiar host y puertos con el lanzador o con variables de entorno:

```powershell
# Con el lanzador (recomendado): abre http://127.0.0.1:3000
.\run.ps1 -FrontendPort 3000 -BackendPort 9000
.\run.ps1 -FrontendPort 8080 -HostAddr 0.0.0.0   # accesible en tu LAN (sin auth: uso local)

# Manual con variables de entorno (Vite lee QUANTUM_*; uvicorn toma --host/--port)
$env:QUANTUM_BACKEND_PORT=9000; $env:QUANTUM_FRONTEND_PORT=3000
cd backend;  python -m uvicorn app.main:app --host 127.0.0.1 --port 9000
cd frontend; npm run dev    # el proxy /api apuntará a :9000 automáticamente
```
Variables: `QUANTUM_FRONTEND_HOST` (127.0.0.1), `QUANTUM_FRONTEND_PORT` (5173),
`QUANTUM_BACKEND_HOST` (127.0.0.1), `QUANTUM_BACKEND_PORT` (8000) y
`QUANTUM_CORS_ORIGINS` (orígenes extra separados por comas para CORS si accedes a la API directa).

## Qué es real y qué no
- **Mercados**: Yahoo Finance (API no oficial, datos con retraso; se indica en pantalla).
  Stooq quedó detrás de un muro anti-bot: el conector existe y falla de forma explícita.
- **Macro**: World Bank (anual, mundial) y FRED vía fredgraph.csv (mensual EEUU, sin clave).
- **Empresas**: SEC EDGAR companyfacts (XBRL). Ratios calculados en backend y etiquetados
  por periodo (anual/trimestral) y formulario.
- **Noticias**: RSS reales (Fed, BCE, Google News RSS). El "resumen" es el extracto del
  propio feed; no se generan resúmenes inventados sin LLM configurado.
- **IA**: sin clave, pipeline determinista que busca datos reales y calcula estadística.
  Con `OPENAI_API_KEY` o `ANTHROPIC_API_KEY` (+ modelo en env) redacta el informe final
  sobre esa evidencia. Ver `.env.example`.

## Tests
```powershell
cd backend
python -m pytest tests -q     # indicadores/quant/backtest puros + smoke API (sin red en unitarios)
```

## Estado por fases
F1 Fundación ✔ · F2 Data Engine ✔ (4 conectores + caché + trazabilidad) ·
F3 Markets/Companies ✔ · F4 Macro + mapa ✔ · F5 Quant Lab ✔ · F6 Backtest/Scenarios ✔ ·
F7 Quantum AI ✔ (determinista + LLM opcional) · F8 Informes/Alertas/Portfolio ✔
Limitaciones explícitas en `docs/ARCHITECTURE.md`.
