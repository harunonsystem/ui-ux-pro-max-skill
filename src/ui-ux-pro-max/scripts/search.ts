#!/usr/bin/env node
/**
 * UI/UX Pro Max Search - BM25 search engine for UI/UX style guides
 * Usage: npx tsx search.ts "<query>" [--domain <domain>] [--stack <stack>] [--max-results 3]
 *        npx tsx search.ts "<query>" --design-system [-p "Project Name"]
 *        npx tsx search.ts "<query>" --design-system --persist [-p "Project Name"] [--page "dashboard"]
 *
 * Domains: style, prompt, color, chart, landing, product, ux, typography, google-fonts
 * Stacks: react, nextjs, vue, svelte, astro, swiftui, react-native, flutter, nuxtjs, nuxt-ui, html-tailwind, shadcn, jetpack-compose, threejs
 *
 * Persistence (Master + Overrides pattern):
 *   --persist    Save design system to design-system/MASTER.md
 *   --page       Also create a page-specific override file in design-system/pages/
 */

import {
  CSV_CONFIG,
  AVAILABLE_STACKS,
  MAX_RESULTS,
  search,
  search_stack,
  SearchResult,
} from "./core";
import { generate_design_system } from "./design_system";

// ── Types ──────────────────────────────────────────────────────────────────

interface ParsedArgs {
  query: string;
  domain: string | null;
  stack: string | null;
  maxResults: number;
  json: boolean;
  designSystem: boolean;
  projectName: string | null;
  format: "ascii" | "markdown";
  persist: boolean;
  page: string | null;
  outputDir: string | null;
}

// ── Argument Parser ────────────────────────────────────────────────────────

function printUsage(): void {
  const domains = Object.keys(CSV_CONFIG).join(", ");
  const stacks = AVAILABLE_STACKS.join(", ");
  console.error(`Usage: npx tsx search.ts "<query>" [options]

Positional:
  query                    Search query (required)

Options:
  --domain, -d <domain>    Search domain (${domains})
  --stack, -s <stack>      Stack-specific search (${stacks})
  --max-results, -n <num>  Max results (default: ${MAX_RESULTS})
  --json                   Output as JSON
  --design-system, -ds     Generate complete design system recommendation
  --project-name, -p <name> Project name for design system output
  --format, -f <format>    Output format: ascii | markdown (default: ascii)
  --persist                Save design system to design-system/MASTER.md
  --page <page>            Create page-specific override file
  --output-dir, -o <dir>   Output directory for persisted files
  --help, -h               Show this help message`);
}

function parseArgs(argv: string[]): ParsedArgs {
  // Skip node and script path
  const args = argv.slice(2);

  const parsed: ParsedArgs = {
    query: "",
    domain: null,
    stack: null,
    maxResults: MAX_RESULTS,
    json: false,
    designSystem: false,
    projectName: null,
    format: "ascii",
    persist: false,
    page: null,
    outputDir: null,
  };

  const domainChoices = Object.keys(CSV_CONFIG);
  const formatChoices = ["ascii", "markdown"];
  let i = 0;

  while (i < args.length) {
    const arg = args[i];

    if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    } else if (arg === "--domain" || arg === "-d") {
      i++;
      const val = args[i];
      if (!val || !domainChoices.includes(val)) {
        console.error(`Error: --domain must be one of: ${domainChoices.join(", ")}`);
        process.exit(1);
      }
      parsed.domain = val;
    } else if (arg === "--stack" || arg === "-s") {
      i++;
      const val = args[i];
      if (!val || !AVAILABLE_STACKS.includes(val)) {
        console.error(`Error: --stack must be one of: ${AVAILABLE_STACKS.join(", ")}`);
        process.exit(1);
      }
      parsed.stack = val;
    } else if (arg === "--max-results" || arg === "-n") {
      i++;
      const val = parseInt(args[i], 10);
      if (isNaN(val)) {
        console.error("Error: --max-results must be an integer");
        process.exit(1);
      }
      parsed.maxResults = val;
    } else if (arg === "--json") {
      parsed.json = true;
    } else if (arg === "--design-system" || arg === "-ds") {
      parsed.designSystem = true;
    } else if (arg === "--project-name" || arg === "-p") {
      i++;
      parsed.projectName = args[i] ?? null;
    } else if (arg === "--format" || arg === "-f") {
      i++;
      const val = args[i];
      if (!val || !formatChoices.includes(val)) {
        console.error(`Error: --format must be one of: ${formatChoices.join(", ")}`);
        process.exit(1);
      }
      parsed.format = val as "ascii" | "markdown";
    } else if (arg === "--persist") {
      parsed.persist = true;
    } else if (arg === "--page") {
      i++;
      parsed.page = args[i] ?? null;
    } else if (arg === "--output-dir" || arg === "-o") {
      i++;
      parsed.outputDir = args[i] ?? null;
    } else if (!arg.startsWith("-") && !parsed.query) {
      parsed.query = arg;
    } else if (!arg.startsWith("-")) {
      // Extra positional - treat as part of query
      parsed.query += ` ${arg}`;
    } else {
      console.error(`Error: Unknown option: ${arg}`);
      printUsage();
      process.exit(1);
    }

    i++;
  }

  if (!parsed.query) {
    console.error("Error: query is required");
    printUsage();
    process.exit(1);
  }

  return parsed;
}

// ── Output Formatting ──────────────────────────────────────────────────────

function format_output(result: SearchResult): string {
  /** Format results for Claude consumption (token-optimized) */
  if (result.error) {
    return `Error: ${result.error}`;
  }

  const output: string[] = [];

  if (result.stack) {
    output.push("## UI Pro Max Stack Guidelines");
    output.push(`**Stack:** ${result.stack} | **Query:** ${result.query}`);
  } else {
    output.push("## UI Pro Max Search Results");
    output.push(`**Domain:** ${result.domain} | **Query:** ${result.query}`);
  }
  output.push(`**Source:** ${result.file} | **Found:** ${result.count} results\n`);

  const results = result.results ?? [];
  for (let idx = 0; idx < results.length; idx++) {
    const row = results[idx];
    output.push(`### Result ${idx + 1}`);
    for (const [key, value] of Object.entries(row)) {
      let valueStr = String(value);
      if (valueStr.length > 300) {
        valueStr = valueStr.slice(0, 300) + "...";
      }
      output.push(`- **${key}:** ${valueStr}`);
    }
    output.push("");
  }

  return output.join("\n");
}

// ── Main ───────────────────────────────────────────────────────────────────

function main(): void {
  const args = parseArgs(process.argv);

  // Design system takes priority
  if (args.designSystem) {
    const result = generate_design_system(
      args.query,
      args.projectName ?? undefined,
      args.format,
      args.persist,
      args.page ?? undefined,
      args.outputDir ?? undefined,
    );
    console.log(result);

    // Print persistence confirmation
    if (args.persist) {
      const projectSlug = args.projectName
        ? args.projectName.toLowerCase().replace(/ /g, "-")
        : "default";
      console.log("\n" + "=".repeat(60));
      console.log(`\u2705 Design system persisted to design-system/${projectSlug}/`);
      console.log(
        `   \uD83D\uDCC4 design-system/${projectSlug}/MASTER.md (Global Source of Truth)`,
      );
      if (args.page) {
        const pageFilename = args.page.toLowerCase().replace(/ /g, "-");
        console.log(
          `   \uD83D\uDCC4 design-system/${projectSlug}/pages/${pageFilename}.md (Page Overrides)`,
        );
      }
      console.log("");
      console.log(
        `\uD83D\uDCD6 Usage: When building a page, check design-system/${projectSlug}/pages/[page].md first.`,
      );
      console.log(`   If exists, its rules override MASTER.md. Otherwise, use MASTER.md.`);
      console.log("=".repeat(60));
    }
  }
  // Stack search
  else if (args.stack) {
    const result = search_stack(args.query, args.stack, args.maxResults);
    if (args.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(format_output(result));
    }
  }
  // Domain search
  else {
    const result = search(args.query, args.domain, args.maxResults);
    if (args.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(format_output(result));
    }
  }
}

main();
