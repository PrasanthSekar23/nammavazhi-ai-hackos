import type { ReactNode } from "react";
import styles from "./Badge.module.css";

export type BadgeTone = "sample" | "mock" | "live" | "draft";

/** Small status label. Used to mark sample, mock, live and draft content. */
export function Badge({ tone, children }: { readonly tone: BadgeTone; readonly children: ReactNode }) {
  return (
    <span className={`${styles.badge} ${styles[tone]}`} data-badge={tone}>
      {children}
    </span>
  );
}
