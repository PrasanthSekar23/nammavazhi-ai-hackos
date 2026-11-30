import type { NextConfig } from "next";

// Opt this project out of Next.js anonymous telemetry. Setting the variable here,
// instead of running `next telemetry disable`, avoids writing per-user global
// configuration. Next.js evaluates this file before it initialises telemetry.
process.env.NEXT_TELEMETRY_DISABLED = "1";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Frame-Options", value: "DENY" },
  // Microphone is limited to this origin (needed for voice input); camera and location are never used.
  { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Stop `next dev` from creating and re-adding a managed AGENTS.md in the repository.
  // Agent instructions for this project live in CLAUDE.md.
  agentRules: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
