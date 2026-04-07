#!/usr/bin/env npx tsx
/**
 * Slide Token Validator (Legacy Wrapper)
 * Now delegates to html-token-validator.ts for unified HTML validation.
 *
 * For new usage, prefer:
 *   npx tsx html-token-validator.ts --type slides
 *   npx tsx html-token-validator.ts --type infographics
 *   npx tsx html-token-validator.ts                       # All HTML assets
 */

import { execFileSync } from "child_process";
import * as path from "path";

const SCRIPT_DIR = __dirname;
const UNIFIED_VALIDATOR = path.join(SCRIPT_DIR, "html-token-validator.ts");

function main(): void {
  const args = process.argv.slice(2);

  // If no files specified, default to slides type
  let cmd: string[];
  if (args.every((arg) => arg.startsWith("-"))) {
    cmd = ["--type", "slides", ...args];
  } else {
    cmd = [...args];
  }

  try {
    execFileSync("npx", ["tsx", UNIFIED_VALIDATOR, ...cmd], {
      stdio: "inherit",
    });
  } catch (e: any) {
    process.exit(e.status || 1);
  }
}

main();
