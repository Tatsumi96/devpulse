import { formatPercent } from "@/lib/format";

interface ProgressBarProps {
  percent: number;
  color?: string;
  label?: string;
  height?: number;
}

/** Barre de progression ; le pourcentage est aussi annoncé en texte. */
export function ProgressBar({ percent, color = "var(--color-accent)", label, height = 6 }: ProgressBarProps) {
  const value = Math.max(0, Math.min(100, percent));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className="bg-panel-2 w-full overflow-hidden rounded-full"
      style={{ height }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none"
        style={{ width: `${value}%`, background: color }}
      />
    </div>
  );
}

interface ProgressRingProps {
  percent: number;
  size?: number;
  stroke?: number;
  color?: string;
  label: string;
  caption?: string;
}

/** Anneau de progression avec le pourcentage au centre. */
export function ProgressRing({ percent, size = 148, stroke = 10, color = "var(--color-accent)", label, caption }: ProgressRingProps) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const value = Math.max(0, Math.min(100, percent));
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label} : ${formatPercent(value)}`}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--color-panel-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="transition-[stroke-dashoffset] duration-1000 ease-out motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute text-center">
        <p className="font-mono text-3xl font-semibold tabular-nums">{formatPercent(value)}</p>
        {caption && <p className="text-faint text-xs">{caption}</p>}
      </div>
    </div>
  );
}
