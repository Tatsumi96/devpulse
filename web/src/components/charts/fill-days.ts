import { addDays, localDay } from "@/lib/format";
import type { Day } from "@/lib/types";

const EMPTY = { commits: 0, additions: 0, deletions: 0, minutes: 0, areas: {} };

/** Les `count` derniers jours jusqu'à aujourd'hui, jours sans commit compris. */
export function lastDays(days: Day[], count: number, today = new Date()): Day[] {
  const byDate = new Map(days.map((d) => [d.date, d]));
  return Array.from({ length: count }, (_, i) => {
    const date = localDay(addDays(today, i - count + 1));
    return byDate.get(date) ?? { date, ...EMPTY };
  });
}
