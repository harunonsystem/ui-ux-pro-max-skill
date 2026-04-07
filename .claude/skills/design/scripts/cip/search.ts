#!/usr/bin/env npx tsx
/**
 * CIP Design Search CLI - Search corporate identity design guidelines
 */

import { search, searchAll, getCipBrief } from "./core";

function formatResults(results: Record<string, string>[]): string {
  if (!results || results.length === 0) {
    return "No results found.";
  }

  const output: string[] = [];
  for (let i = 0; i < results.length; i++) {
    output.push(`\n${"=".repeat(60)}`);
    output.push(`Result ${i + 1}:`);
    for (const [key, value] of Object.entries(results[i])) {
      if (value) {
        output.push(`  ${key}: ${value}`);
      }
    }
  }
  return output.join("\n");
}

function formatBrief(brief: ReturnType<typeof getCipBrief>): string {
  const output: string[] = [];
  output.push(`\n${"=".repeat(60)}`);
  output.push(`CIP DESIGN BRIEF: ${brief.brand_name}`);
  output.push("=".repeat(60));

  if (brief.industry && Object.keys(brief.industry).length > 0) {
    output.push(`\n📊 INDUSTRY: ${brief.industry["Industry"] ?? "N/A"}`);
    output.push(`   Style: ${brief.industry["CIP Style"] ?? "N/A"}`);
    output.push(`   Mood: ${brief.industry["Mood"] ?? "N/A"}`);
  }

  if (brief.style && Object.keys(brief.style).length > 0) {
    output.push(`\n🎨 DESIGN STYLE: ${brief.style["Style Name"] ?? "N/A"}`);
    output.push(`   Description: ${brief.style["Description"] ?? "N/A"}`);
    output.push(`   Materials: ${brief.style["Materials"] ?? "N/A"}`);
    output.push(`   Finishes: ${brief.style["Finishes"] ?? "N/A"}`);
  }

  if (brief.color_system) {
    output.push(`\n🎯 COLOR SYSTEM:`);
    output.push(`   Primary: ${brief.color_system.primary || "N/A"}`);
    output.push(`   Secondary: ${brief.color_system.secondary || "N/A"}`);
  }

  output.push(`\n✏️ TYPOGRAPHY: ${brief.typography || "N/A"}`);

  if (brief.recommended_deliverables && brief.recommended_deliverables.length > 0) {
    output.push(`\n📦 RECOMMENDED DELIVERABLES:`);
    for (const d of brief.recommended_deliverables) {
      const desc = (d["Description"] ?? "").slice(0, 60);
      output.push(`   • ${d["Deliverable"] ?? "N/A"}: ${desc}...`);
    }
  }

  return output.join("\n");
}

function parseArgs(argv: string[]): {
  query: string;
  domain?: string;
  max: number;
  all: boolean;
  cipBrief: boolean;
  brand: string;
  style?: string;
  json: boolean;
} {
  const args = argv.slice(2);
  let query = "";
  let domain: string | undefined;
  let max = 3;
  let all = false;
  let cipBrief = false;
  let brand = "BrandName";
  let style: string | undefined;
  let json = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--domain" || arg === "-d") {
      domain = args[++i];
    } else if (arg === "--max" || arg === "-m") {
      max = parseInt(args[++i], 10);
    } else if (arg === "--all" || arg === "-a") {
      all = true;
    } else if (arg === "--cip-brief" || arg === "-c") {
      cipBrief = true;
    } else if (arg === "--brand" || arg === "-b") {
      brand = args[++i];
    } else if (arg === "--style" || arg === "-s") {
      style = args[++i];
    } else if (arg === "--json" || arg === "-j") {
      json = true;
    } else if (!arg.startsWith("-")) {
      query = arg;
    }
  }

  if (!query) {
    console.error("Usage: npx tsx search.ts <query> [options]");
    console.error("");
    console.error("Options:");
    console.error("  --domain, -d    Search domain (deliverable, style, industry, mockup)");
    console.error("  --max, -m       Max results (default: 3)");
    console.error("  --all, -a       Search all domains");
    console.error("  --cip-brief, -c Generate CIP brief");
    console.error("  --brand, -b     Brand name for CIP brief");
    console.error("  --style, -s     Style override for CIP brief");
    console.error("  --json, -j      Output as JSON");
    process.exit(1);
  }

  return { query, domain, max, all, cipBrief, brand, style, json };
}

function main(): void {
  const args = parseArgs(process.argv);

  if (args.cipBrief) {
    const brief = getCipBrief(args.brand, args.query, args.style);
    if (args.json) {
      console.log(JSON.stringify(brief, null, 2));
    } else {
      console.log(formatBrief(brief));
    }
  } else if (args.all) {
    const results = searchAll(args.query, args.max);
    if (args.json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      for (const [domain, items] of Object.entries(results)) {
        console.log(`\n${"#".repeat(60)}`);
        console.log(`# ${domain.toUpperCase()}`);
        console.log(formatResults(items));
      }
    }
  } else {
    const result = search(args.query, args.domain ?? null, args.max);
    if (args.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(`\nDomain: ${result.domain}`);
      console.log(`Query: ${result.query}`);
      console.log(`Results: ${result.count}`);
      console.log(formatResults(result.results ?? []));
    }
  }
}

main();
