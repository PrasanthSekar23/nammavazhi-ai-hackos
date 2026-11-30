import { useRef, type KeyboardEvent } from "react";

/**
 * Tamil and Hindi are often typed with an input method editor (IME), where Enter commits
 * the composed characters. That Enter must never submit or confirm. Browsers mark it with
 * `isComposing`, and Safari (which fires `compositionend` before the keydown) with keyCode
 * 229. No time window is used after a commit: Android keyboards commit the word just
 * before their Send key, and that Send must work the first time.
 */
export function useCompositionGuard() {
  const composing = useRef(false);

  const isComposing = (event: KeyboardEvent) =>
    composing.current || event.nativeEvent.isComposing || event.keyCode === 229;

  return {
    isComposing,
    inputProps: {
      onCompositionStart: () => {
        composing.current = true;
      },
      onCompositionEnd: () => {
        composing.current = false;
      },
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === "Enter" && isComposing(event)) event.preventDefault();
      },
    },
  };
}
