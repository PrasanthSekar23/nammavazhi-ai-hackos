import { ConfigError, MissingCredentialError } from "@/core/errors";
import { Secret } from "@/core/config/secret";

/**
 * Every environment variable the app reads. Nothing else in the environment is consulted,
 * so credentials inherited from other projects can never be picked up by accident.
 */
export const ENV_VARS = {
  providerMode: "NAMMAVAZHI_PROVIDER_MODE",
  sarvamApiKey: "NAMMAVAZHI_SARVAM_API_KEY",
  reasoningProvider: "NAMMAVAZHI_REASONING_PROVIDER",
  reasoningModel: "NAMMAVAZHI_REASONING_MODEL",
  anthropicApiKey: "NAMMAVAZHI_ANTHROPIC_API_KEY",
  designPreview: "NAMMAVAZHI_DESIGN_PREVIEW",
  liveCreditLimit: "NAMMAVAZHI_LIVE_CREDIT_LIMIT",
} as const;

/** Default live budget: the owner-approved verification limit for Round 2 (in Sarvam credits). */
export const DEFAULT_LIVE_CREDIT_LIMIT = 20;

export const PROVIDER_MODES = ["mock", "live"] as const;
export type ProviderMode = (typeof PROVIDER_MODES)[number];

/** "sarvam" uses the same NAMMAVAZHI_SARVAM_API_KEY (Round 2); "anthropic" needs its own key. */
export const REASONING_PROVIDERS = ["anthropic", "sarvam"] as const;
export type ReasoningProviderId = (typeof REASONING_PROVIDERS)[number];

export interface RuntimeConfig {
  readonly mode: ProviderMode;
  readonly sarvam: {
    readonly apiKey: Secret | null;
  };
  readonly reasoning: {
    readonly provider: ReasoningProviderId | null;
    /** No default: the model is chosen explicitly after an approved benchmark. */
    readonly model: string | null;
    readonly anthropicApiKey: Secret | null;
  };
  /**
   * Serves the development-only /design preview with sample data. Off unless explicitly
   * enabled, so a production build never exposes it by accident.
   */
  readonly designPreview: boolean;
  /** Hard cap on estimated provider spend in live mode, in credits (1 credit = ₹1). */
  readonly liveCreditLimit: number;
}

export type EnvSource = Readonly<Record<string, string | undefined>>;

function readValue(env: EnvSource, name: string): string | null {
  const trimmed = env[name]?.trim();
  return trimmed ? trimmed : null;
}

function readSecret(env: EnvSource, name: string): Secret | null {
  const value = readValue(env, name);
  return value === null ? null : new Secret(value);
}

/** Reads a value restricted to `allowed`. The error never echoes the received value. */
function readChoice<T extends string>(env: EnvSource, name: string, allowed: readonly T[]): T | null {
  const value = readValue(env, name);
  if (value === null) return null;
  const match = allowed.find((option) => option === value);
  if (match === undefined) {
    throw new ConfigError(`${name} must be one of: ${allowed.join(", ")}.`);
  }
  return match;
}

const FLAG_VALUES = { "1": true, true: true, "0": false, false: false } as const;

/** Reads an on/off flag ("1"/"true" or "0"/"false"). The error never echoes the value. */
function readFlag(env: EnvSource, name: string): boolean | null {
  const value = readChoice(env, name, Object.keys(FLAG_VALUES) as (keyof typeof FLAG_VALUES)[]);
  return value === null ? null : FLAG_VALUES[value];
}

/** Reads a credit limit between 0 and 1000. The error never echoes the value. */
function readCreditLimit(env: EnvSource, name: string): number | null {
  const value = readValue(env, name);
  if (value === null) return null;
  const number = Number(value);
  if (!/^\d+(\.\d+)?$/.test(value) || !(number >= 0 && number <= 1000)) {
    throw new ConfigError(`${name} must be a number of credits between 0 and 1000.`);
  }
  return number;
}

/** Builds the runtime configuration. Mock mode is the default and needs no credentials. */
export function loadRuntimeConfig(env: EnvSource): RuntimeConfig {
  return Object.freeze({
    mode: readChoice(env, ENV_VARS.providerMode, PROVIDER_MODES) ?? "mock",
    sarvam: Object.freeze({
      apiKey: readSecret(env, ENV_VARS.sarvamApiKey),
    }),
    reasoning: Object.freeze({
      provider: readChoice(env, ENV_VARS.reasoningProvider, REASONING_PROVIDERS),
      model: readValue(env, ENV_VARS.reasoningModel),
      anthropicApiKey: readSecret(env, ENV_VARS.anthropicApiKey),
    }),
    designPreview: readFlag(env, ENV_VARS.designPreview) ?? false,
    liveCreditLimit: readCreditLimit(env, ENV_VARS.liveCreditLimit) ?? DEFAULT_LIVE_CREDIT_LIMIT,
  });
}

/** For real Sarvam operations only. Throws if the NAMMAVAZHI_* credential is missing. */
export function requireSarvamApiKey(config: RuntimeConfig): Secret {
  if (config.sarvam.apiKey === null) {
    throw new MissingCredentialError(ENV_VARS.sarvamApiKey);
  }
  return config.sarvam.apiKey;
}

export interface LiveReasoningSettings {
  readonly provider: ReasoningProviderId;
  readonly model: string;
  readonly apiKey: Secret;
}

/** For real reasoning-model operations only. Requires provider, model and credential. */
export function requireLiveReasoning(config: RuntimeConfig): LiveReasoningSettings {
  const { provider, model, anthropicApiKey } = config.reasoning;
  if (provider === null) {
    throw new ConfigError(`${ENV_VARS.reasoningProvider} must be set to use a live reasoning model.`);
  }
  if (model === null) {
    throw new ConfigError(
      `${ENV_VARS.reasoningModel} must be set: there is deliberately no default reasoning model.`,
    );
  }
  if (provider === "sarvam") {
    return { provider, model, apiKey: requireSarvamApiKey(config) };
  }
  if (anthropicApiKey === null) {
    throw new MissingCredentialError(ENV_VARS.anthropicApiKey);
  }
  return { provider, model, apiKey: anthropicApiKey };
}
