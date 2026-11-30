import type { CSSProperties } from "react";
import { ringGeometry } from "@/core/design/kolam";
import styles from "./KolamRing.module.css";

export type RingState = "idle" | "recording" | "tooQuiet" | "processing" | "speaking" | "error" | "disabled";

/**
 * Eight dots on a circle, each enclosed by its own loop of the two woven strands (as in a
 * sikku kolam), sized so the loops clear the 48 px mic disc inside the 72 px ring.
 */
export const RING_DOTS = 8;
const RING = ringGeometry({ dots: RING_DOTS, radius: 30.5, amplitude: 4.4, padding: 1.1 });

/** How strongly each dot responds to the voice level, so the ring ripples rather than pulses uniformly. */
const DOT_WEIGHTS = [0.6, 1, 0.7, 0.9, 0.55, 0.95, 0.65, 0.85] as const;

/**
 * The kolam voice ring. Purely visual (aria-hidden): the button around it carries the
 * accessible name, and state is also shown as text. `--nv-level` (0–1) on any ancestor
 * drives the dots while recording or speaking; it is updated without React re-renders.
 */
export function KolamRing({ state }: { readonly state: RingState }) {
  return (
    <svg
      className={styles.ring}
      viewBox={`0 0 ${RING.width} ${RING.height}`}
      data-ring-state={state}
      aria-hidden="true"
      focusable="false"
    >
      <path d={RING.strands[0]} className={`${styles.strand} ${styles.strandA}`} pathLength={100} />
      <path d={RING.strands[1]} className={`${styles.strand} ${styles.strandB}`} pathLength={100} />
      {RING.dots.map((dot, index) => (
        <circle
          key={index}
          cx={dot.x}
          cy={dot.y}
          r={2.1}
          className={styles.dot}
          style={{ "--w": DOT_WEIGHTS[index % DOT_WEIGHTS.length], "--i": index } as CSSProperties}
        />
      ))}
    </svg>
  );
}
