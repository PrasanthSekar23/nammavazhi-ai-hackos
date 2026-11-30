import styles from "./JourneyPath.module.css";

export interface JourneyStage {
  readonly id: string;
  readonly label: string;
}

export interface JourneyPathProps {
  readonly stages: readonly JourneyStage[];
  /** Index of the current stage. */
  readonly current: number;
  readonly orientation: "horizontal" | "vertical";
  /** Accessible name of the list, e.g. "Your progress". */
  readonly label: string;
  readonly statusLabels: { readonly done: string; readonly current: string; readonly upcoming: string };
  /**
   * Horizontal top-bar mode: phones show only the current stage with "n/3"; tablets add
   * every node; from 1024 px every stage name is shown. Screen readers always get all stages.
   */
  readonly compact?: boolean;
}

/**
 * The Explain → Say it back → Act path. Stages are data, so the flow can be renamed or
 * extended for a different challenge. State is shown by shape (filled, ring, hollow) as
 * well as colour, and announced to screen readers. It is a list, not navigation: the
 * stages are progress, not links.
 */
export function JourneyPath({ stages, current, orientation, label, statusLabels, compact = false }: JourneyPathProps) {
  return (
    <ol
      role="list"
      aria-label={label}
      className={styles.list}
      data-orientation={orientation}
      data-compact={compact ? "true" : undefined}
    >
      {stages.map((stage, index) => {
        const state = index < current ? "done" : index === current ? "current" : "upcoming";
        return (
          <li key={stage.id} className={styles.stage} data-state={state} aria-current={state === "current" ? "step" : undefined}>
            <span className={styles.node} aria-hidden="true" />
            <span className={state !== "current" && compact ? styles.minor : styles.label}>
              {stage.label}
              <span className="nv-visually-hidden">, {statusLabels[state]}</span>
            </span>
            {compact && state === "current" ? (
              <span className={styles.count} aria-hidden="true">
                {index + 1}/{stages.length}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
