import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { Icon, type IconName } from "./Icon";
import styles from "./Button.module.css";

export type ButtonVariant = "primary" | "accent" | "secondary" | "quiet" | "danger" | "onDawn";

interface CommonProps {
  readonly variant?: ButtonVariant;
  readonly size?: "md" | "lg";
  readonly icon?: IconName;
  readonly iconPosition?: "start" | "end";
  readonly fullWidth?: boolean;
  readonly children: ReactNode;
  readonly className?: string;
}

type AsButton = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className"> & {
    readonly href?: undefined;
    /** React 19 passes refs as props; it reaches the native button. */
    readonly ref?: Ref<HTMLButtonElement>;
  };
type AsLink = CommonProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "children" | "className" | "href"> & { readonly href: string };

export type ButtonProps = AsButton | AsLink;

const OWN_PROPS = ["variant", "size", "icon", "iconPosition", "fullWidth", "children", "className", "href"] as const;

/** Native attributes only (aria-*, data-*, handlers…), without this component's own props. */
function nativeAttributes(props: ButtonProps): Record<string, unknown> {
  const rest: Record<string, unknown> = { ...props };
  for (const key of OWN_PROPS) delete rest[key];
  return rest;
}

/** A button, or a link styled as one when `href` is given. Minimum target 48 × 48 px. */
export function Button(props: ButtonProps) {
  const { variant = "primary", size = "md", icon, iconPosition = "start", fullWidth, children, className } = props;
  const classes = [
    styles.button,
    styles[variant],
    size === "lg" ? styles.lg : "",
    fullWidth ? styles.fullWidth : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");
  const content = (
    <>
      {icon && iconPosition === "start" ? <Icon name={icon} className={styles.icon} /> : null}
      <span>{children}</span>
      {icon && iconPosition === "end" ? <Icon name={icon} className={styles.icon} /> : null}
    </>
  );

  if (props.href !== undefined) {
    return (
      <Link {...(nativeAttributes(props) as AnchorHTMLAttributes<HTMLAnchorElement>)} href={props.href} className={classes}>
        {content}
      </Link>
    );
  }
  return (
    <button
      {...(nativeAttributes(props) as ButtonHTMLAttributes<HTMLButtonElement>)}
      type={props.type ?? "button"}
      className={classes}
    >
      {content}
    </button>
  );
}
