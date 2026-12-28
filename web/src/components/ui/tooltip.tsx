"use client";

import { useState } from "react";
import type { ReactNode } from "react";

export interface TooltipState {
  x: number;
  y: number;
  content: ReactNode;
}

/** Infobulle de graphique positionnée dans un conteneur relatif. */
export function useTooltip() {
  const [tip, setTip] = useState<TooltipState | null>(null);
  const node = tip ? (
    <div
      role="tooltip"
      className="border-line-strong bg-panel-2/95 pointer-events-none absolute z-20 max-w-64 -translate-x-1/2 -translate-y-full rounded-lg border px-3 py-2 text-xs shadow-xl shadow-black/40 backdrop-blur"
      style={{ left: tip.x, top: tip.y - 8 }}
    >
      {tip.content}
    </div>
  ) : null;
  return { show: setTip, hide: () => setTip(null), node };
}

/** Position du curseur relative au conteneur `.relative` le plus proche. */
export function pointer(event: React.MouseEvent, container: HTMLElement | null) {
  const box = container?.getBoundingClientRect();
  return { x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) };
}
