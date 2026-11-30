import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextCoreWebVitals,
  ...nextTypescript,

  // Project isolation: application code must not read the environment directly.
  // All configuration flows through src/server/runtime.ts, which reads only NAMMAVAZHI_* variables.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/server/runtime.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "process",
          property: "env",
          message: "Read configuration only through src/server/runtime.ts (NAMMAVAZHI_* variables).",
        },
      ],
    },
  },
  // Never reference inherited global provider keys anywhere in application code.
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/^(ANTHROPIC|OPENAI|SARVAM)_API_KEY$/]",
          message: "Inherited global API keys must never be read. Use the NAMMAVAZHI_* variables.",
        },
      ],
    },
  },

  // Shared core stays platform-free so the future Expo app can reuse it unchanged:
  // no React, Next.js, Node built-ins or server-only code in src/core.
  {
    files: ["src/core/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["react", "react-dom", "react/*", "next", "next/*", "server-only", "node:*"],
              message: "src/core must stay framework-free (shared with the future mobile app).",
            },
            {
              group: ["@/app/*", "@/ui/*", "@/server/*", "@/providers/*", "@/prototype/*", "@/browser/*"],
              message: "src/core must not depend on app, UI, browser, server, provider or prototype code.",
            },
          ],
        },
      ],
    },
  },
  // Reusable UI must not depend on prototype screens or sample content.
  {
    files: ["src/ui/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/prototype/*", "@/server/*", "@/providers/*"],
              message: "src/ui is reusable: no prototype data, server or provider code.",
            },
          ],
        },
      ],
    },
  },

  // Browser adapters (microphone, recorder, playback, speech API client) talk to this app's
  // own API only: never to providers, server code or prototype content.
  {
    files: ["src/browser/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/server/*", "@/providers/*", "@/prototype/*", "@/app/*", "server-only", "node:*"],
              message: "src/browser runs in the browser: no server, provider, prototype or Node code.",
            },
          ],
        },
      ],
    },
  },

  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".npm-cache/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "blob-report/**",
    "design-review/**",
    ".claude/worktrees/**",
  ]),
]);
