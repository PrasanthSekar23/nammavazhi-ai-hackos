import { inspect } from "node:util";
import { describe, expect, it } from "vitest";
import {
  ENV_VARS,
  loadRuntimeConfig,
  requireLiveReasoning,
  requireSarvamApiKey,
} from "@/core/config/runtime-config";
import { ConfigError, MissingCredentialError } from "@/core/errors";

// Obviously fake values. They are never real credentials.
const FAKE_SARVAM = "test-only-fake-sarvam";
const FAKE_ANTHROPIC = "test-only-fake-claude";
const INHERITED = "inherited-global-value";

describe("loadRuntimeConfig", () => {
  it("defaults to mock mode with no credentials when the environment is empty", () => {
    const config = loadRuntimeConfig({});
    expect(config.mode).toBe("mock");
    expect(config.sarvam.apiKey).toBeNull();
    expect(config.reasoning).toEqual({ provider: null, model: null, anthropicApiKey: null });
  });

  it("treats blank and whitespace-only values as unset", () => {
    const config = loadRuntimeConfig({
      [ENV_VARS.providerMode]: "   ",
      [ENV_VARS.sarvamApiKey]: "",
      [ENV_VARS.reasoningModel]: "\t",
    });
    expect(config.mode).toBe("mock");
    expect(config.sarvam.apiKey).toBeNull();
    expect(config.reasoning.model).toBeNull();
  });

  it("rejects an unknown provider mode without echoing the received value", () => {
    const load = () => loadRuntimeConfig({ [ENV_VARS.providerMode]: "lve-typo-value" });
    expect(load).toThrow(ConfigError);
    expect(load).toThrow("NAMMAVAZHI_PROVIDER_MODE must be one of: mock, live.");
    expect(load).not.toThrow(/lve-typo-value/);
  });

  it("rejects an unknown reasoning provider", () => {
    expect(() => loadRuntimeConfig({ [ENV_VARS.reasoningProvider]: "someone-else" })).toThrow(
      ConfigError,
    );
  });

  it("never falls back to inherited global API keys", () => {
    const config = loadRuntimeConfig({
      ANTHROPIC_API_KEY: INHERITED,
      OPENAI_API_KEY: INHERITED,
      SARVAM_API_KEY: INHERITED,
      [ENV_VARS.providerMode]: "live",
      [ENV_VARS.reasoningProvider]: "anthropic",
      [ENV_VARS.reasoningModel]: "benchmark-pending",
    });
    expect(config.sarvam.apiKey).toBeNull();
    expect(config.reasoning.anthropicApiKey).toBeNull();
    expect(() => requireSarvamApiKey(config)).toThrow(MissingCredentialError);
    expect(() => requireLiveReasoning(config)).toThrow(MissingCredentialError);
    expect(JSON.stringify(config)).not.toContain(INHERITED);
  });

  it("reads credentials only from NAMMAVAZHI_* variables", () => {
    const config = loadRuntimeConfig({
      [ENV_VARS.sarvamApiKey]: FAKE_SARVAM,
      [ENV_VARS.reasoningProvider]: "anthropic",
      [ENV_VARS.reasoningModel]: "benchmark-pending",
      [ENV_VARS.anthropicApiKey]: FAKE_ANTHROPIC,
    });
    expect(requireSarvamApiKey(config).reveal()).toBe(FAKE_SARVAM);
    const reasoning = requireLiveReasoning(config);
    expect(reasoning.provider).toBe("anthropic");
    expect(reasoning.model).toBe("benchmark-pending");
    expect(reasoning.apiKey.reveal()).toBe(FAKE_ANTHROPIC);
  });

  it("has no default reasoning model", () => {
    const config = loadRuntimeConfig({
      [ENV_VARS.reasoningProvider]: "anthropic",
      [ENV_VARS.anthropicApiKey]: FAKE_ANTHROPIC,
    });
    expect(config.reasoning.model).toBeNull();
    expect(() => requireLiveReasoning(config)).toThrow(/NAMMAVAZHI_REASONING_MODEL/);
  });

  it("requires a reasoning provider before any live reasoning call", () => {
    const config = loadRuntimeConfig({ [ENV_VARS.reasoningModel]: "benchmark-pending" });
    expect(() => requireLiveReasoning(config)).toThrow(/NAMMAVAZHI_REASONING_PROVIDER/);
  });

  it("redacts credentials in JSON, string conversion and inspection", () => {
    const config = loadRuntimeConfig({
      [ENV_VARS.sarvamApiKey]: FAKE_SARVAM,
      [ENV_VARS.anthropicApiKey]: FAKE_ANTHROPIC,
    });
    const renderings = [
      JSON.stringify(config),
      String(config.sarvam.apiKey),
      `${config.reasoning.anthropicApiKey}`,
      inspect(config, { depth: 10 }),
    ];
    for (const rendered of renderings) {
      expect(rendered).not.toContain(FAKE_SARVAM);
      expect(rendered).not.toContain(FAKE_ANTHROPIC);
    }
    expect(JSON.stringify(config)).toContain("[REDACTED]");
  });

  it("keeps the design preview off unless NAMMAVAZHI_DESIGN_PREVIEW enables it", () => {
    expect(loadRuntimeConfig({}).designPreview).toBe(false);
    expect(loadRuntimeConfig({ NODE_ENV: "development" }).designPreview).toBe(false);
    expect(loadRuntimeConfig({ [ENV_VARS.designPreview]: "1" }).designPreview).toBe(true);
    expect(loadRuntimeConfig({ [ENV_VARS.designPreview]: "true" }).designPreview).toBe(true);
    expect(loadRuntimeConfig({ [ENV_VARS.designPreview]: "0" }).designPreview).toBe(false);
  });

  it("rejects an invalid design preview flag without echoing it", () => {
    const load = () => loadRuntimeConfig({ [ENV_VARS.designPreview]: "yes-please" });
    expect(load).toThrow(ConfigError);
    expect(load).not.toThrow(/yes-please/);
  });

  it("returns an immutable configuration", () => {
    const config = loadRuntimeConfig({});
    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.sarvam)).toBe(true);
    expect(Object.isFrozen(config.reasoning)).toBe(true);
  });
});
