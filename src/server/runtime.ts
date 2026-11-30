import "server-only";
import { loadRuntimeConfig, type RuntimeConfig } from "@/core/config/runtime-config";
import { ACTIVE_PACK } from "@/content";
import { createProviders } from "@/providers/registry";
import type { ProviderSet } from "@/providers/types";

/**
 * The only module that reads the server environment. `loadRuntimeConfig` picks out the
 * NAMMAVAZHI_* variables and ignores everything else.
 */
export function getRuntimeConfig(): RuntimeConfig {
  return loadRuntimeConfig(process.env);
}

export function getProviders(): ProviderSet {
  return createProviders(getRuntimeConfig(), { mockSpeechScript: ACTIVE_PACK.demoTranscripts });
}
