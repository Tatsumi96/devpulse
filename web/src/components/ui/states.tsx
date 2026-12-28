import { AlertTriangle, Inbox, RotateCw } from "lucide-react";
import type { ReactNode } from "react";

export function Loading({ label = "Chargement…" }: { label?: string }) {
  return (
    <div role="status" className="grid gap-3">
      <span className="sr-only">{label}</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="bg-panel h-24 animate-pulse rounded-xl motion-reduce:animate-none" />
      ))}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : "Une erreur inattendue est survenue.";
  return (
    <div role="alert" className="border-critical/40 bg-critical/10 flex flex-wrap items-center gap-3 rounded-xl border p-4">
      <AlertTriangle aria-hidden size={18} className="text-critical" />
      <p className="text-sm">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="border-line-strong hover:bg-panel-2 ml-auto inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm"
        >
          <RotateCw aria-hidden size={14} />
          Réessayer
        </button>
      )}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="text-faint flex flex-col items-center gap-2 py-10 text-center text-sm">
      <Inbox aria-hidden size={22} />
      {children}
    </div>
  );
}
