#!/usr/bin/env npx tsx
/**
 * HTML Design Token Validator
 * Ensures all HTML assets (slides, infographics, etc.) use design tokens.
 * Source of truth: assets/design-tokens.css
 *
 * Usage:
 *   npx tsx html-token-validator.ts                    # Validate all HTML assets
 *   npx tsx html-token-validator.ts --type slides      # Validate only slides
 *   npx tsx html-token-validator.ts --type infographics # Validate only infographics
 *   npx tsx html-token-validator.ts path/to/file.html  # Validate specific file
 */

import * as fs from "fs";
import * as path from "path";

// Project root relative to this script
const PROJECT_ROOT = path.resolve(__dirname, "..", "..", "..", "..", "..");
const TOKENS_CSS_PATH = path.join(PROJECT_ROOT, "assets", "design-tokens.css");

// Asset directories to validate
const ASSET_DIRS: Record<string, string> = {
  slides: path.join(PROJECT_ROOT, "assets", "designs", "slides"),
  infographics: path.join(PROJECT_ROOT, "assets", "infographics"),
};

// Patterns that indicate hardcoded values (should use tokens)
const FORBIDDEN_PATTERNS: [RegExp, string][] = [
  [/#[0-9A-Fa-f]{3,8}\b/g, "hex color"],
  [/rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)/g, "rgb color"],
  [/rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*[\d.]+\s*\)/g, "rgba color"],
  [/hsl\([^)]+\)/g, "hsl color"],
  [/font-family:\s*'[^v][^a][^r][^']*',/g, "hardcoded font"],
  [/font-family:\s*"[^v][^a][^r][^"]*",/g, "hardcoded font"],
];

// Allowed rgba patterns (brand colors with transparency - CSS limitation)
const ALLOWED_RGBA_PATTERNS: RegExp[] = [
  /rgba\(\s*59\s*,\s*130\s*,\s*246/, // --color-primary (#3B82F6)
  /rgba\(\s*245\s*,\s*158\s*,\s*11/, // --color-secondary (#F59E0B)
  /rgba\(\s*16\s*,\s*185\s*,\s*129/, // --color-accent (#10B981)
  /rgba\(\s*20\s*,\s*184\s*,\s*166/, // --color-accent alt (#14B8A6)
  /rgba\(\s*0\s*,\s*0\s*,\s*0/, // black transparency (common)
  /rgba\(\s*255\s*,\s*255\s*,\s*255/, // white transparency (common)
  /rgba\(\s*15\s*,\s*23\s*,\s*42/, // --color-surface (#0F172A)
  /rgba\(\s*7\s*,\s*11\s*,\s*20/, // --color-background (#070B14)
];

// Allowed exceptions (external images, etc.)
const ALLOWED_EXCEPTIONS = [
  "pexels.com",
  "unsplash.com",
  "youtube.com",
  "ytimg.com",
  "googlefonts",
  "fonts.googleapis.com",
  "fonts.gstatic.com",
];

class ValidationResult {
  filePath: string;
  errors: string[] = [];
  warnings: string[] = [];
  passed = true;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  addError(msg: string): void {
    this.errors.push(msg);
    this.passed = false;
  }

  addWarning(msg: string): void {
    this.warnings.push(msg);
  }
}

function loadCssVariables(): Record<string, string> {
  const variables: Record<string, string> = {};
  if (fs.existsSync(TOKENS_CSS_PATH)) {
    const content = fs.readFileSync(TOKENS_CSS_PATH, "utf-8");
    const re = /(--[\w-]+):\s*([^;]+);/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(content)) !== null) {
      variables[match[1]] = match[2].trim();
    }
  }
  return variables;
}

function isInsideBlock(
  content: string,
  matchPos: number,
  openTag: string,
  closeTag: string,
): boolean {
  const pre = content.substring(0, matchPos);
  const tagOpen = pre.lastIndexOf(openTag);
  const tagClose = pre.lastIndexOf(closeTag);
  return tagOpen > tagClose;
}

function isAllowedException(context: string): boolean {
  const contextLower = context.toLowerCase();
  return ALLOWED_EXCEPTIONS.some((exc) => contextLower.includes(exc));
}

function isAllowedRgba(matchText: string): boolean {
  return ALLOWED_RGBA_PATTERNS.some((pattern) => pattern.test(matchText));
}

function getContext(content: string, pos: number, chars = 100): string {
  const start = Math.max(0, pos - chars);
  const end = Math.min(content.length, pos + chars);
  return content.substring(start, end);
}

function validateHtml(content: string, filePath: string, verbose = false): ValidationResult {
  const result = new ValidationResult(filePath);

  // 1. Check for design-tokens.css import
  if (!content.includes("design-tokens.css")) {
    result.addError("Missing design-tokens.css import");
  }

  // 2. Check for forbidden patterns in CSS
  for (const [pattern, description] of FORBIDDEN_PATTERNS) {
    // Reset regex lastIndex for global patterns
    const re = new RegExp(pattern.source, pattern.flags);
    let match: RegExpExecArray | null;
    while ((match = re.exec(content)) !== null) {
      const matchText = match[0];
      const matchPos = match.index;
      const ctx = getContext(content, matchPos);

      // Skip if in <script> block (Chart.js allowed)
      if (isInsideBlock(content, matchPos, "<script", "</script>")) {
        if (verbose) {
          result.addWarning(`Allowed in <script>: ${matchText}`);
        }
        continue;
      }

      // Skip if in allowed exception context (external URLs)
      if (isAllowedException(ctx)) {
        if (verbose) {
          result.addWarning(`Allowed external: ${matchText}`);
        }
        continue;
      }

      // Skip rgba using brand colors (needed for transparency effects)
      if (description === "rgba color" && isAllowedRgba(matchText)) {
        if (verbose) {
          result.addWarning(`Allowed brand rgba: ${matchText}`);
        }
        continue;
      }

      // Skip if part of var() reference (false positive)
      if (ctx.includes("var(") && ctx.includes(matchText)) {
        const escapedMatch = matchText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const varPattern = new RegExp(`var\\([^)]*${escapedMatch}[^)]*\\)`);
        if (varPattern.test(ctx)) {
          continue;
        }
      }

      // Error if in <style> or inline style
      if (isInsideBlock(content, matchPos, "<style", "</style>")) {
        result.addError(`Hardcoded ${description} in <style>: ${matchText}`);
      } else if (ctx.includes('style="')) {
        result.addError(`Hardcoded ${description} in inline style: ${matchText}`);
      }
    }
  }

  // 3. Check for required var() usage indicators
  const tokenPatterns = [
    /var\(--color-/g,
    /var\(--primitive-/g,
    /var\(--typography-/g,
    /var\(--card-/g,
    /var\(--button-/g,
  ];

  let tokenCount = 0;
  for (const tp of tokenPatterns) {
    const matches = content.match(tp);
    tokenCount += matches ? matches.length : 0;
  }

  if (tokenCount < 5) {
    result.addWarning(
      `Low token usage (${tokenCount} var() references). Consider using more design tokens.`,
    );
  }

  return result;
}

function validateFile(filePath: string, verbose = false): ValidationResult {
  if (!fs.existsSync(filePath)) {
    const result = new ValidationResult(filePath);
    result.addError("File not found");
    return result;
  }

  const content = fs.readFileSync(filePath, "utf-8");
  return validateHtml(content, filePath, verbose);
}

function validateDirectory(dirPath: string, verbose = false): ValidationResult[] {
  const results: ValidationResult[] = [];
  if (fs.existsSync(dirPath)) {
    const files = fs
      .readdirSync(dirPath)
      .filter((f) => f.endsWith(".html"))
      .sort();
    for (const file of files) {
      results.push(validateFile(path.join(dirPath, file), verbose));
    }
  }
  return results;
}

function printResult(result: ValidationResult, verbose = false): void {
  const status = result.passed ? "\u2713" : "\u2717";
  console.log(`  ${status} ${path.basename(result.filePath)}`);

  if (result.errors.length > 0) {
    const shown = result.errors.slice(0, 5);
    for (const error of shown) {
      console.log(`      |-- ${error}`);
    }
    if (result.errors.length > 5) {
      console.log(`      \`-- ... and ${result.errors.length - 5} more errors`);
    }
  }

  if (verbose && result.warnings.length > 0) {
    const shown = result.warnings.slice(0, 3);
    for (const warning of shown) {
      console.log(`      [warn] ${warning}`);
    }
  }
}

function printSummary(allResults: Record<string, ValidationResult[]>): boolean {
  let totalFiles = 0;
  let totalPassed = 0;
  let totalErrors = 0;

  console.log("\n" + "=".repeat(60));
  console.log("HTML DESIGN TOKEN VALIDATION SUMMARY");
  console.log("=".repeat(60));

  for (const [assetType, results] of Object.entries(allResults)) {
    if (results.length === 0) continue;

    const passed = results.filter((r) => r.passed).length;
    const failed = results.length - passed;
    const errors = results.reduce((sum, r) => sum + r.errors.length, 0);

    totalFiles += results.length;
    totalPassed += passed;
    totalErrors += errors;

    const status = failed === 0 ? "\u2713" : "\u2717";
    console.log(`\n${status} ${assetType.toUpperCase()}: ${passed}/${results.length} passed`);

    for (const result of results) {
      if (!result.passed) {
        printResult(result);
      }
    }
  }

  console.log("\n" + "-".repeat(60));
  if (totalErrors === 0) {
    console.log(`\u2713 ALL PASSED: ${totalPassed}/${totalFiles} files valid`);
  } else {
    console.log(
      `\u2717 FAILED: ${totalFiles - totalPassed}/${totalFiles} files have issues (${totalErrors} total errors)`,
    );
  }
  console.log("-".repeat(60));

  return totalErrors === 0;
}

function main(): void {
  const args = process.argv.slice(2);

  const hasFlag = (flag: string): boolean => args.includes(flag);
  const getFlagValue = (flag: string): string | undefined => {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : undefined;
  };
  const _positional = args.filter(
    (a) =>
      (!a.startsWith("-") && !["slides", "infographics", "all"].includes(a)) ||
      (!args.includes("-t") && !args.includes("--type") && !a.startsWith("-")),
  );

  const verbose = hasFlag("-v") || hasFlag("--verbose");

  // Show colors mode
  if (hasFlag("--colors")) {
    const variables = loadCssVariables();
    console.log("\nDesign Tokens (from design-tokens.css):");
    console.log("-".repeat(40));
    const sorted = Object.entries(variables).sort((a, b) => a[0].localeCompare(b[0]));
    for (const [name, value] of sorted.slice(0, 30)) {
      console.log(`  ${name}: ${value}`);
    }
    if (sorted.length > 30) {
      console.log(`  ... and ${sorted.length - 30} more`);
    }
    return;
  }

  const allResults: Record<string, ValidationResult[]> = {};

  // Determine type
  const typeArg = getFlagValue("-t") || getFlagValue("--type") || "all";

  // Collect positional file args (exclude flag values)
  const fileArgs: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (
      a === "-t" ||
      a === "--type" ||
      a === "-v" ||
      a === "--verbose" ||
      a === "--colors" ||
      a === "--fix"
    ) {
      if (a === "-t" || a === "--type") i++; // skip value
      continue;
    }
    if (!a.startsWith("-") && a.endsWith(".html")) {
      fileArgs.push(a);
    }
  }

  // Validate specific files
  if (fileArgs.length > 0) {
    const results: ValidationResult[] = [];
    for (const filePath of fileArgs) {
      const resolved = path.resolve(filePath);
      if (fs.existsSync(resolved)) {
        results.push(validateFile(resolved, verbose));
      } else {
        const result = new ValidationResult(resolved);
        result.addError("File not found");
        results.push(result);
      }
    }
    allResults["specified"] = results;
  } else {
    // Validate by type
    const typesToCheck = typeArg === "all" ? Object.keys(ASSET_DIRS) : [typeArg];

    for (const assetType of typesToCheck) {
      if (assetType in ASSET_DIRS) {
        const results = validateDirectory(ASSET_DIRS[assetType], verbose);
        allResults[assetType] = results;
      }
    }
  }

  // Print results
  const success = printSummary(allResults);

  if (!success) {
    process.exit(1);
  }
}

main();
