import { latticeGeometry } from "@/core/design/kolam";
import styles from "./Kolam.module.css";

const MARK = latticeGeometry({ columns: 3, rows: 3, spacing: 7, amplitude: 1.5, padding: 1, diamond: true });

/** The NammaVazhi mark: a small woven kolam knot. Decorative; the link around it carries the name. */
export function KolamMark({ size = "1.75rem" }: { readonly size?: string }) {
  return (
    <svg
      className={styles.svg}
      viewBox={`0 0 ${MARK.width} ${MARK.height}`}
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      data-kolam="mark"
    >
      {MARK.strands.map((d, index) => (
        <path key={index} d={d} className={styles.strand} strokeWidth={1.3} style={{ stroke: "var(--nv-color-primary)" }} />
      ))}
      {MARK.dots.map((dot, index) => (
        <circle
          key={index}
          cx={dot.x}
          cy={dot.y}
          r={1.1}
          className={styles.dot}
          style={{ fill: "var(--nv-color-turmeric-strong)" }}
        />
      ))}
    </svg>
  );
}
