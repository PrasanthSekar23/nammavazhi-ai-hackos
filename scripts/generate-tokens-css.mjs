// Regenerates src/ui/theme/tokens.css from src/core/design/tokens.ts (the source of truth).
// Run with `npm run tokens`. Node 24 strips TypeScript types natively, so no build step or
// extra dependency is needed. tests/unit/design-tokens.test.ts fails if the files drift apart.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tokensCss } from "../src/core/design/tokens.ts";

const target = fileURLToPath(new URL("../src/ui/theme/tokens.css", import.meta.url));
writeFileSync(target, tokensCss(), "utf8");
console.log(`tokens: wrote ${target}`);
