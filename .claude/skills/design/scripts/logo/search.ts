#!/usr/bin/env npx tsx
/**
 * Logo Design Search - CLI for searching logo design guidelines
 * Usage: npx tsx search.ts "<query>" [--domain <domain>] [--max-results 3]
 *        npx tsx search.ts "<query>" --design-brief [-p "Brand Name"]
 *
 * Domains: style, color, industry
 */

import { CSV_CONFIG, MAX_RESULTS, search, searchAll, SearchResult } from "./core";

function formatOutput(result: SearchResult): string {
  if (result.error) {
    return `Error: ${result.error}`;
  }

  const output: string[] = [];
  output.push("## Logo Design Search Results");
  output.push(`**Domain:** ${result.domain} | **Query:** ${result.query}`);
  output.push(`**Source:** ${result.file} | **Found:** ${result.count} results\n`);

  for (let i = 0; i < result.results.length; i++) {
    const row = result.results[i];
    output.push(`### Result ${i + 1}`);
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

function generateDesignBrief(query: string, brandName?: string | null): string {
  const results = searchAll(query, 2);

  const output: string[] = [];
  output.push("=".repeat(60));
  if (brandName) {
    output.push(`  LOGO DESIGN BRIEF: ${brandName.toUpperCase()}`);
  } else {
    output.push("  LOGO DESIGN BRIEF");
  }
  output.push("=".repeat(60));
  output.push(`  Query: ${query}`);
  output.push("=".repeat(60));
  output.push("");

  // Industry recommendations
  if (results["industry"]) {
    output.push("## INDUSTRY ANALYSIS");
    for (const r of results["industry"]) {
      output.push(`**Industry:** ${r["Industry"] ?? "N/A"}`);
      output.push(`- Recommended Styles: ${r["Recommended Styles"] ?? "N/A"}`);
      output.push(`- Colors: ${r["Primary Colors"] ?? "N/A"}`);
      output.push(`- Typography: ${r["Typography"] ?? "N/A"}`);
      output.push(`- Symbols: ${r["Common Symbols"] ?? "N/A"}`);
      output.push(`- Mood: ${r["Mood"] ?? "N/A"}`);
      output.push(`- Best Practices: ${r["Best Practices"] ?? "N/A"}`);
      output.push(`- Avoid: ${r["Avoid"] ?? "N/A"}`);
      output.push("");
    }
  }

  // Style recommendations
  if (results["style"]) {
    output.push("## STYLE RECOMMENDATIONS");
    for (const r of results["style"]) {
      output.push(`**${r["Style Name"] ?? "N/A"}** (${r["Category"] ?? "N/A"})`);
      output.push(`- Colors: ${r["Primary Colors"] ?? "N/A"} | ${r["Secondary Colors"] ?? "N/A"}`);
      output.push(`- Typography: ${r["Typography"] ?? "N/A"}`);
      output.push(`- Effects: ${r["Effects"] ?? "N/A"}`);
      output.push(`- Best For: ${r["Best For"] ?? "N/A"}`);
      output.push(`- Complexity: ${r["Complexity"] ?? "N/A"}`);
      output.push("");
    }
  }

  // Color recommendations
  if (results["color"]) {
    output.push("## COLOR PALETTE OPTIONS");
    for (const r of results["color"]) {
      output.push(`**${r["Palette Name"] ?? "N/A"}**`);
      output.push(`- Primary: ${r["Primary Hex"] ?? "N/A"}`);
      output.push(`- Secondary: ${r["Secondary Hex"] ?? "N/A"}`);
      output.push(`- Accent: ${r["Accent Hex"] ?? "N/A"}`);
      output.push(`- Background: ${r["Background Hex"] ?? "N/A"}`);
      output.push(`- Psychology: ${r["Psychology"] ?? "N/A"}`);
      output.push("");
    }
  }

  output.push("=".repeat(60));
  return output.join("\n");
}

// ============ CLI ============
function parseArgs(argv: string[]): {
  query: string;
  domain?: string;
  maxResults: number;
  json: boolean;
  designBrief: boolean;
  brandName?: string;
} {
  const args = argv.slice(2);
  let query = "";
  let domain: string | undefined;
  let maxResults = MAX_RESULTS;
  let json = false;
  let designBrief = false;
  let brandName: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--domain" || arg === "-d") {
      domain = args[++i];
    } else if (arg === "--max-results" || arg === "-n") {
      maxResults = parseInt(args[++i], 10);
    } else if (arg === "--json") {
      json = true;
    } else if (arg === "--design-brief" || arg === "-db") {
      designBrief = true;
    } else if (arg === "--brand-name" || arg === "-p") {
      brandName = args[++i];
    } else if (!arg.startsWith("-")) {
      query = arg;
    }
  }

  if (!query) {
    console.error(
      "Usage: npx tsx search.ts <query> [--domain <domain>] [--max-results 3] [--design-brief] [-p brand]",
    );
    console.error(`Domains: ${Object.keys(CSV_CONFIG).join(", ")}`);
    process.exit(1);
  }

  return { query, domain, maxResults, json, designBrief, brandName };
}

function main(): void {
  const args = parseArgs(process.argv);

  if (args.designBrief) {
    const result = generateDesignBrief(args.query, args.brandName);
    console.log(result);
  } else {
    const result = search(args.query, args.domain, args.maxResults);
    if (args.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(formatOutput(result));
    }
  }
}

main();
