/**
 * Errors raised by NammaVazhi code. Messages are safe to log: they name configuration
 * variables and providers, but never include credential values or user content.
 */
export type ErrorCode =
  | "CONFIG_INVALID"
  | "CREDENTIAL_MISSING"
  | "LIVE_PROVIDER_UNAVAILABLE"
  | "PROVIDER_INPUT_INVALID"
  | "OUTPUT_FORMAT_INVALID"
  | "MOCK_SCRIPT_MISSING"
  | "PROVIDER_REQUEST_FAILED"
  | "LIVE_BUDGET_EXHAUSTED";

export class NammaVazhiError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "NammaVazhiError";
    this.code = code;
  }
}

/** Configuration is present but invalid, or a required non-secret setting is missing. */
export class ConfigError extends NammaVazhiError {
  constructor(message: string) {
    super("CONFIG_INVALID", message);
    this.name = "ConfigError";
  }
}

/** A real-provider operation was attempted without its NAMMAVAZHI_* credential. */
export class MissingCredentialError extends NammaVazhiError {
  readonly variable: string;

  constructor(variable: string) {
    super(
      "CREDENTIAL_MISSING",
      `${variable} is not set. Live provider operations need it; mock mode does not.`,
    );
    this.name = "MissingCredentialError";
    this.variable = variable;
  }
}

/** A real provider was requested but is not implemented or approved yet. No request is sent. */
export class LiveProviderUnavailableError extends NammaVazhiError {
  constructor(providerId: string) {
    super(
      "LIVE_PROVIDER_UNAVAILABLE",
      `Live provider "${providerId}" is not implemented or approved yet. No request was sent.`,
    );
    this.name = "LiveProviderUnavailableError";
  }
}

/** The caller passed input a provider cannot accept (for example, empty audio). */
export class ProviderInputError extends NammaVazhiError {
  constructor(message: string) {
    super("PROVIDER_INPUT_INVALID", message);
    this.name = "ProviderInputError";
  }
}

/**
 * Model output did not match the expected schema. Passing the schema check only proves the
 * output's format; it is never treated as evidence that the content is correct.
 */
export class StructuredOutputError extends NammaVazhiError {
  constructor(task: string) {
    super("OUTPUT_FORMAT_INVALID", `Output for task "${task}" did not match the expected format.`);
    this.name = "StructuredOutputError";
  }
}

/** Why a live provider request failed, in terms the API can map to a user-facing error. */
export type ProviderFailureKind = "rateLimited" | "unavailable" | "rejected" | "timeout";

/**
 * A live provider request failed. The message names the provider and the HTTP status only:
 * never the request content, the response body or a credential.
 */
export class ProviderRequestError extends NammaVazhiError {
  readonly kind: ProviderFailureKind;

  constructor(providerId: string, kind: ProviderFailureKind, status?: number) {
    super("PROVIDER_REQUEST_FAILED", `${providerId} request failed (${kind}${status ? `, HTTP ${status}` : ""}).`);
    this.name = "ProviderRequestError";
    this.kind = kind;
  }
}

/** A live request was refused locally because it would exceed the approved credit limit. */
export class LiveBudgetExhaustedError extends NammaVazhiError {
  constructor() {
    super("LIVE_BUDGET_EXHAUSTED", "The approved live credit limit has been reached. No request was sent.");
    this.name = "LiveBudgetExhaustedError";
  }
}
