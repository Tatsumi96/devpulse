/** Petite courbe de tendance, sans axe : à placer à côté d'un chiffre. */
export function Sparkline({ values, color = "var(--color-series-1)", width = 120, height = 28 }: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const step = width / (values.length - 1);
  const points = values.map((v, i) => `${i * step},${height - 2 - (v / max) * (height - 4)}`);
  return (
    <svg width={width} height={height} aria-hidden className="overflow-visible">
      <polyline points={`0,${height} ${points.join(" ")} ${width},${height}`} fill={color} opacity={0.12} />
      <polyline points={points.join(" ")} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
