import { ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";

/* ===== Superficies ===== */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`q-card-shadow q-glass rounded-[var(--q-radius)] border border-[var(--q-line)] bg-[var(--q-panel)] ${className}`}>
      {children}
    </div>
  );
}

export function Panel({ title, sub, right, children, className = "" }: {
  title?: string; sub?: string; right?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <Card className={`overflow-hidden ${className}`}>
      {(title || right) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--q-line)] px-4 py-3">
          <div>
            {title && <div className="text-sm font-semibold text-[var(--q-text)]">{title}</div>}
            {sub && <div className="mt-0.5 text-xs text-[var(--q-mut)]">{sub}</div>}
          </div>
          {right}
        </div>
      )}
      {children}
    </Card>
  );
}

export function Badge({ children, tone = "mut" }: { children: ReactNode; tone?: "mut" | "up" | "down" | "accent" }) {
  const cls = {
    mut: "border-[var(--q-line)] bg-[var(--q-panel2)] text-[var(--q-mut)]",
    up: "border-[var(--q-up)]/40 bg-[color-mix(in_srgb,var(--q-up)_14%,transparent)] text-[var(--q-up)]",
    down: "border-[var(--q-down)]/40 bg-[color-mix(in_srgb,var(--q-down)_14%,transparent)] text-[var(--q-down)]",
    accent: "border-[var(--q-accent)]/40 bg-[color-mix(in_srgb,var(--q-accent)_14%,transparent)] text-[var(--q-accent)]",
  }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${cls}`}>{children}</span>;
}

/* ===== Cabeceras ===== */
export function SectionTitle({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="max-w-3xl">
        <div className="mb-1.5 h-[3px] w-10 rounded-full bg-gradient-to-r from-[var(--q-accent)] to-[var(--q-accent2)]" />
        <h2 className="text-[1.65rem] font-semibold leading-tight tracking-tight text-[var(--q-text)]">{title}</h2>
        {sub && <p className="mt-1.5 text-sm leading-relaxed text-[var(--q-mut)]">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

/* ===== Métricas ===== */
export function Stat({ label, value, sub, color }: { label: string; value: ReactNode; sub?: string; color?: string }) {
  return (
    <Card className="group px-[var(--q-cardp)] py-[var(--q-statpy)] transition-colors hover:border-[var(--q-accent)]/60">
      <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--q-mut)]">{label}</div>
      <div className={`mt-1 text-lg font-semibold tabular-nums ${color || "text-[var(--q-text)]"}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-[var(--q-mut)]">{sub}</div>}
    </Card>
  );
}

/* ===== Estados ===== */
export function Spinner({ text = "Obteniendo datos reales…" }: { text?: string }) {
  return (
    <div className="flex items-center gap-3 py-10 text-sm text-[var(--q-mut)]">
      <Loader2 className="h-5 w-5 animate-spin text-[var(--q-accent)]" /> {text}
    </div>
  );
}

export function Skeleton({ className = "", height = 16 }: { className?: string; height?: number }) {
  return <div className={`q-skel ${className}`} style={{ height }} aria-hidden />;
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <Card className="px-4 py-4">
      <Skeleton height={14} className="mb-3 w-1/3" />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} height={12} className={`mb-2 ${i === lines - 1 ? "w-2/3" : "w-full"}`} />
      ))}
    </Card>
  );
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--q-line)] bg-[var(--q-panel2)]">
        <Inbox className="h-5 w-5 text-[var(--q-mut)]" />
      </div>
      <div className="text-sm font-medium text-[var(--q-text)]">{title}</div>
      <p className="max-w-md text-sm text-[var(--q-mut)]">{text}</p>
      {action}
    </div>
  );
}

export function ErrorBox({ error }: { error: string }) {
  return (
    <div className="flex gap-3 rounded-[var(--q-radius)] border border-[var(--q-down)]/40 bg-[color-mix(in_srgb,var(--q-down)_10%,transparent)] px-4 py-3 text-sm text-[var(--q-text)]">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--q-down)]" />
      <div>
        <div className="font-medium">Dato no disponible</div>
        <div className="mt-0.5 break-words text-[var(--q-text2)]">{error}</div>
        <div className="mt-1 text-xs text-[var(--q-mut)]">QUANTUM no rellena huecos con valores inventados. Consulta la fuente en Ajustes → Calidad de datos.</div>
      </div>
    </div>
  );
}

/* ===== Controles ===== */
export const inputCls =
  "rounded-[var(--q-radius-sm)] border border-[var(--q-line)] bg-[var(--q-panel2)] px-3 py-2 text-sm text-[var(--q-text)] placeholder:text-[var(--q-mut2)] transition hover:border-[var(--q-mut2)]";
export const btnCls =
  "rounded-[var(--q-radius-sm)] bg-[var(--q-accent)] px-4 py-2 text-sm font-medium text-white shadow-[0_6px_16px_-8px_var(--q-accent)] transition hover:bg-[var(--q-accent-hover)] active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100";
export const btnGhost =
  "rounded-[var(--q-radius-sm)] border border-[var(--q-line)] bg-[var(--q-panel2)] px-3 py-2 text-sm text-[var(--q-text2)] transition hover:border-[var(--q-accent)] hover:text-[var(--q-text)] active:scale-[0.97] disabled:opacity-50";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-[var(--q-mut)]">{label}</span>
      {children}
    </label>
  );
}

export function SourceNote({ source, fetchedAt, stale, warning }: any) {
  if (!source) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-[var(--q-mut)]">
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--q-accent)]" />
      <span>Fuente: <span className="text-[var(--q-text2)]">{source}</span></span>
      {fetchedAt && <span>· Obtenido: {String(fetchedAt).replace("T", " ").slice(0, 19)} UTC</span>}
      {stale && <span className="text-amber-400">· Caché obsoleta (fuente no disponible)</span>}
      {warning && <span className="text-amber-400">· {warning}</span>}
    </div>
  );
}
