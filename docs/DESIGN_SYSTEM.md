# QUANTUM Design System — "Terminal editorial"

Identidad: terminal financiera de nueva generación. Principios: jerarquía editorial
(titulares grandes, datos densos pero respirados), hairlines en vez de cajas pesadas,
un único acento eléctrico con gradiente cian→violeta usado con cuentagotas, y cada
gráfico anclado a datos reales con fuente visible.

## Tokens (variables CSS en prefs.ts / index.css)
- Color: `--q-bg` (negro azulado), `--q-sidebar`, `--q-panel`, `--q-panel2` (grafitos),
  `--q-line/--q-line2` (hairlines), `--q-text/--q-text2`, `--q-mut/--q-mut2` (fríos),
  `--q-accent` (azul eléctrico o personalizado), `--q-accent2` (violeta), `--q-up/--q-down`,
  `--q-grid` para gráficos. Cinco temas + acento libre.
- Radios: `--q-radius` / `--q-radius-sm` (Rectas 6px · Suaves 14px · Redondas 22px).
- Densidad: `--q-navpy`, `--q-cardp`, `--q-statpy` (Compacta/Cómoda/Amplia).
- Tipo: escala por `fontScale` (raíz 14/16/18px). Display: Inter tight (Institucional/Sistema)
  o Georgia (Editorial). Números siempre `tabular-nums`.
- Movimiento: transiciones de página con Motion (fade+desplazamiento 8px, 180ms),
  respeto a `data-motion=reduce` y preferencia del sistema vía MotionConfig.

## Componentes (src/components/ui.tsx)
Card, Panel (cabecera con título/sub/acción), SectionTitle (PageHeader),
Stat refinado, Badge, Skeleton/SkeletonCard (shimmer), EmptyState, ErrorBox con
fuente, Spinner, inputs/botones con feedback `active:scale` y foco con anillo de acento,
Field. Charts (Charts.tsx) leen colores del tema vía cssVar().

## Shell (App.tsx)
Barra lateral con estado en vivo del backend (dot real desde /api/health), topbar con
reloj local, buscador rápido de símbolos + watchlist, botón Apariencia, avatar con
iniciales del nombre elegido, y navegación móvil por chips con scroll horizontal.

## Reglas
1. Nada de datos inventados en la UI: estados vacíos lo dicen y enlazan a la acción.
2. Motion solo para responder a acciones (cambio de página, hover, press).
3. Responsive: escritorio prioritario; tablas con scroll-x; gráficos a ancho completo.
4. Los temas claro/oscuro comparten componentes vía variables: prohibido fijar hex en vistas.
