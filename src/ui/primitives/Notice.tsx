import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import styles from "./Notice.module.css";

export type NoticeTone = "error" | "caution" | "info";

const ICONS: Readonly<Record<NoticeTone, IconName>> = { error: "alert", caution: "shield", info: "info" };

export interface NoticeProps {
  readonly tone: NoticeTone;
  readonly title: string;
  readonly children?: ReactNode;
  readonly actions?: ReactNode;
  /** Heading level for the title, to fit the page outline. */
  readonly level?: 2 | 3;
  readonly icon?: IconName;
}

/**
 * Inline message with an icon, a title, guidance and recovery actions. Errors explain
 * what happened and how to fix it, in the interface's voice; they never apologise.
 */
export function Notice({ tone, title, children, actions, level = 2, icon }: NoticeProps) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section className={styles.notice} data-tone={tone} role={tone === "error" ? "alert" : undefined}>
      <span className={styles.icon}>
        <Icon name={icon ?? ICONS[tone]} />
      </span>
      <div className={styles.body}>
        <Heading className={styles.title}>{title}</Heading>
        {children ? <div className={styles.text}>{children}</div> : null}
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </section>
  );
}
