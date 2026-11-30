"use client";

import { useState } from "react";
import { Button } from "@/ui/primitives/Button";
import styles from "./Screens.module.css";

/** Opens the browser's print dialog; the summary has a print stylesheet. */
export function PrintButton({ label }: { readonly label: string }) {
  return (
    <Button variant="secondary" icon="print" onClick={() => window.print()}>
      {label}
    </Button>
  );
}

/** Copies the steps as plain text and confirms the result in a status message. */
export function CopyStepsButton({
  label,
  text,
  copiedMessage,
  failedMessage,
}: {
  readonly label: string;
  readonly text: string;
  readonly copiedMessage: string;
  readonly failedMessage: string;
}) {
  const [message, setMessage] = useState("");
  return (
    <span className={styles.withStatus}>
      <Button
        variant="secondary"
        icon="copy"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setMessage(copiedMessage);
          } catch {
            setMessage(failedMessage);
          }
        }}
      >
        {label}
      </Button>
      <span role="status" className={styles.statusText}>
        {message}
      </span>
    </span>
  );
}
