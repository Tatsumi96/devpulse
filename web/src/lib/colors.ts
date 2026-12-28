import type { Area } from "./types";

/** Couleurs catégorielles, dans l'ordre validé (ne jamais réordonner ni générer de teinte). */
export const SERIES = [
  "var(--color-series-1)",
  "var(--color-series-2)",
  "var(--color-series-3)",
  "var(--color-series-4)",
  "var(--color-series-5)",
  "var(--color-series-6)",
  "var(--color-series-7)",
  "var(--color-series-8)",
] as const;
export const OTHER = "var(--color-series-other)";

/** Couleur fixe d'une partie : suit l'entité (front, back…), jamais son rang. */
const AREA_SLOTS: Record<string, number> = { frontend: 0, backend: 1, docs: 2, code: 3 };

export function areaColor(areaId: string, areas: Area[] = []): string {
  if (areaId === "other") return OTHER;
  if (areaId in AREA_SLOTS) return SERIES[AREA_SLOTS[areaId]];
  const custom = areas.filter((a) => !(a.id in AREA_SLOTS)).findIndex((a) => a.id === areaId);
  return custom >= 0 && custom < 4 ? SERIES[4 + custom] : OTHER;
}

export function areaLabel(areaId: string, areas: Area[] = []): string {
  if (areaId === "other") return "Autre";
  return areas.find((a) => a.id === areaId)?.label ?? areaId;
}

/** Langages courants à couleur fixe ; les autres sont regroupés en gris. */
const LANGUAGE_SLOTS: Record<string, number> = {
  TypeScript: 0,
  Rust: 1,
  Markdown: 2,
  JavaScript: 3,
  CSS: 4,
  SQL: 5,
  TSX: 6,
  Python: 7,
};

export function languageColor(name: string): string {
  return name in LANGUAGE_SLOTS ? SERIES[LANGUAGE_SLOTS[name]] : OTHER;
}

/** Colonnes du graphe git : la couleur suit la branche dessinée, cycle sur la palette. */
export function laneColor(index: number): string {
  return SERIES[index % SERIES.length];
}
