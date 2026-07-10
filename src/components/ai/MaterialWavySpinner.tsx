import type { ReactNode } from "react";

/**
 * Material Design 3 wavy/circular indeterminate progress indicator.
 * Wraps a slotted child (typically <AiMark />) in the spinning circle so the
 * "thinking" state visibly contains the AI icon.
 *
 * Pure SVG + CSS — no dependencies. Animation classes are defined in
 * src/index.css under `@layer components` (.mds-wavy-rotate / .mds-wavy-dash).
 */
interface MaterialWavySpinnerProps {
  size?: "sm" | "md" | "lg";
  className?: string;
  children?: ReactNode;
}

const SIZES: Record<"sm" | "md" | "lg", { box: number; stroke: number; inner: number }> = {
  sm: { box: 22, stroke: 2, inner: 12 },
  md: { box: 28, stroke: 2.25, inner: 16 },
  lg: { box: 40, stroke: 2.75, inner: 22 },
};

const MaterialWavySpinner = ({ size = "sm", className = "", children }: MaterialWavySpinnerProps) => {
  const { box, stroke, inner } = SIZES[size];
  const radius = box / 2 - stroke - 1;
  const cx = box / 2;
  const cy = box / 2;

  return (
    <span
      className={`relative inline-flex items-center justify-center text-primary ${className}`}
      style={{ width: box, height: box }}
      aria-label="Working"
    >
      <svg
        width={box}
        height={box}
        viewBox={`0 0 ${box} ${box}`}
        className="mds-wavy-rotate absolute inset-0"
      >
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          className="mds-wavy-dash"
        />
      </svg>
      <span
        className="relative inline-flex items-center justify-center text-foreground/90"
        style={{ width: inner, height: inner }}
      >
        {children}
      </span>
    </span>
  );
};

export default MaterialWavySpinner;
