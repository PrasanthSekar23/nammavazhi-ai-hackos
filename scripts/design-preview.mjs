// Starts the Next.js development server with the /design preview enabled
// (NAMMAVAZHI_DESIGN_PREVIEW=1) for this process only. Works the same on Windows,
// macOS and Linux without extra dependencies. Usage: `npm run design [-- --port 3001]`.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");

const child = spawn(process.execPath, [nextBin, "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, NAMMAVAZHI_PROVIDER_MODE: "mock", NAMMAVAZHI_DESIGN_PREVIEW: "1" },
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code) => process.exit(code ?? 0));
