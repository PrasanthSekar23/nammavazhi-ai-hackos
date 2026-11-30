import type { CSSProperties, ElementType, ReactNode } from "react";
import styles from "./Layout.module.css";

type Space = "1" | "2" | "3" | "4" | "5" | "6" | "8" | "10" | "12" | "16";

interface LayoutProps {
  readonly as?: ElementType;
  readonly gap?: Space;
  readonly children: ReactNode;
  readonly className?: string;
  readonly [attribute: `data-${string}`]: string | undefined;
}

/** Vertical rhythm: children stacked with a token-based gap. */
export function Stack({ as: Tag = "div", gap = "4", children, className, ...rest }: LayoutProps) {
  return (
    <Tag className={[styles.stack, className].filter(Boolean).join(" ")} style={{ "--gap": `var(--nv-space-${gap})` } as CSSProperties} {...rest}>
      {children}
    </Tag>
  );
}

/** Horizontal group that wraps onto new lines instead of overflowing. */
export function Cluster({
  as: Tag = "div",
  gap = "3",
  children,
  className,
  align = "center",
  ...rest
}: LayoutProps & { readonly align?: "start" | "center" | "end" }) {
  return (
    <Tag
      className={[styles.cluster, className].filter(Boolean).join(" ")}
      style={{ "--gap": `var(--nv-space-${gap})`, "--align": align } as CSSProperties}
      {...rest}
    >
      {children}
    </Tag>
  );
}
