import type { CSSProperties } from "react";
import { latticeGeometry } from "@/core/design/kolam";
import styles from "./Kolam.module.css";

export interface KolamPatternProps {
  readonly columns?: number;
  readonly rows?: number;
  /** Draw itself once on first render (skipped when reduced motion is requested). */
  readonly animated?: boolean;
  readonly className?: string;
}

/**
 * A woven pulli-kolam lattice in rice-white strokes, for the dawn band. Purely
 * decorative (aria-hidden). Colours come from `currentColor`.
 */
export function KolamPattern({ columns = 5, rows = 5, animated = false, className }: KolamPatternProps) {
  const geometry = latticeGeometry({ columns, rows, spacing: 28, amplitude: 6, padding: 4, diamond: true });
  const strandCount = geometry.strands.length;
  const dotCount = geometry.dots.length;
  return (
    <svg
      className={[styles.svg, animated ? styles.animated : "", className].filter(Boolean).join(" ")}
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
      data-kolam="lattice"
    >
      {geometry.strands.map((d, index) => (
        <path
          key={index}
          d={d}
          pathLength={1}
          className={styles.strand}
          strokeWidth={1.6}
          opacity={0.62}
          // Strands start after the dots, one after another over 1.8 s (each takes 2 s).
          style={{ "--delay": `${700 + Math.round((index * 1800) / strandCount)}ms` } as CSSProperties}
        />
      ))}
      {geometry.dots.map((dot, index) => (
        <circle
          key={index}
          cx={dot.x}
          cy={dot.y}
          r={2.6}
          className={styles.dot}
          style={{ "--delay": `${Math.round((index * 700) / dotCount)}ms` } as CSSProperties}
        />
      ))}
    </svg>
  );
}
