const REDACTED = "[REDACTED]";
const NODE_INSPECT: unique symbol = Symbol.for("nodejs.util.inspect.custom");

/**
 * Holds a credential so it cannot leak through logging, string conversion or JSON
 * serialisation. Call `reveal()` only where a provider client needs the raw value.
 */
export class Secret {
  readonly #value: string;

  constructor(value: string) {
    this.#value = value;
  }

  reveal(): string {
    return this.#value;
  }

  toString(): string {
    return REDACTED;
  }

  toJSON(): string {
    return REDACTED;
  }

  [NODE_INSPECT](): string {
    return REDACTED;
  }
}
