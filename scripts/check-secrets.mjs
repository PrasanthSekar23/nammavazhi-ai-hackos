// Scans every file Git could commit (tracked, plus untracked files not excluded by
// .gitignore) for credential-shaped strings. It prints only the file, line and rule name,
// never the matched text, so the scan itself cannot leak a secret into logs.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";

const MAX_BYTES = 2 * 1024 * 1024;

const RULES = [
  { name: "anthropic-api-key", pattern: /sk-ant-[A-Za-z0-9_-]{16,}/ },
  { name: "sarvam-style-api-key", pattern: /\bsk_[A-Za-z0-9]{4,}_[A-Za-z0-9]{12,}\b/ },
  { name: "openai-style-api-key", pattern: /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/ },
  { name: "private-key-block", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  {
    name: "namespaced-credential-with-value",
    pattern: /\bNAMMAVAZHI_[A-Z0-9_]*(?:KEY|TOKEN|SECRET)[ \t]*=[ \t]*[^\s#]+/,
  },
  {
    name: "hardcoded-credential-assignment",
    pattern: /\b(?:api[_-]?key|subscription[_-]?key|secret|token|password)["']?\s*[:=]\s*["'][A-Za-z0-9_\-/+=.]{20,}["']/i,
  },
  // Application code must never mention inherited global keys (see CLAUDE.md).
  { name: "inherited-global-key-reference", pattern: /\b(?:ANTHROPIC|OPENAI|SARVAM)_API_KEY\b/, onlyUnder: "src/" },
];

const listed = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  encoding: "utf8",
});
const files = listed.split("\0").filter((file) => file !== "" && existsSync(file));

const findings = [];
let scanned = 0;

for (const file of files) {
  if (statSync(file).size > MAX_BYTES) continue;
  const buffer = readFileSync(file);
  if (buffer.includes(0)) continue; // binary file
  scanned += 1;
  const lines = buffer.toString("utf8").split(/\r?\n/);
  lines.forEach((line, index) => {
    for (const rule of RULES) {
      if (rule.onlyUnder && !file.startsWith(rule.onlyUnder)) continue;
      if (rule.pattern.test(line)) findings.push(`${file}:${index + 1}  ${rule.name}`);
    }
  });
}

if (findings.length > 0) {
  console.error(`check:secrets: ${findings.length} finding(s) in ${scanned} scanned files:`);
  for (const finding of findings) console.error(`  ${finding}`);
  process.exit(1);
}
console.log(`check:secrets: scanned ${scanned} committable files, 0 findings.`);
