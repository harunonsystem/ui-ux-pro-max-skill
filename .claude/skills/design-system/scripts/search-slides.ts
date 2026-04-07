#!/usr/bin/env npx tsx
// -*- coding: utf-8 -*-
/**
 * Slide Search CLI - Search slide design databases for strategies, layouts, copy, and charts
 */

import { search, searchAll, AVAILABLE_DOMAINS, searchWithContext } from "./slide_search_core";

function formatResult(result: Record<string, string>, domain: string): string {
  const output: string[] = [];

  if (domain === "strategy") {
    output.push(`**${result.strategy_name || "N/A"}**`);
    output.push(`  Slides: ${result.slide_count || "N/A"}`);
    output.push(`  Structure: ${result.structure || "N/A"}`);
    output.push(`  Goal: ${result.goal || "N/A"}`);
    output.push(`  Audience: ${result.audience || "N/A"}`);
    output.push(`  Tone: ${result.tone || "N/A"}`);
    output.push(`  Arc: ${result.narrative_arc || "N/A"}`);
    output.push(`  Source: ${result.sources || "N/A"}`);
  } else if (domain === "layout") {
    output.push(`**${result.layout_name || "N/A"}**`);
    output.push(`  Use case: ${result.use_case || "N/A"}`);
    output.push(`  Zones: ${result.content_zones || "N/A"}`);
    output.push(`  Visual weight: ${result.visual_weight || "N/A"}`);
    output.push(`  CTA: ${result.cta_placement || "N/A"}`);
    output.push(`  Recommended: ${result.recommended_for || "N/A"}`);
    output.push(`  Avoid: ${result.avoid_for || "N/A"}`);
    output.push(`  CSS: ${result.css_structure || "N/A"}`);
  } else if (domain === "copy") {
    output.push(`**${result.formula_name || "N/A"}**`);
    output.push(`  Components: ${result.components || "N/A"}`);
    output.push(`  Use case: ${result.use_case || "N/A"}`);
    output.push(`  Template: ${result.example_template || "N/A"}`);
    output.push(`  Emotion: ${result.emotion_trigger || "N/A"}`);
    output.push(`  Slide type: ${result.slide_type || "N/A"}`);
    output.push(`  Source: ${result.source || "N/A"}`);
  } else if (domain === "chart") {
    output.push(`**${result.chart_type || "N/A"}**`);
    output.push(`  Best for: ${result.best_for || "N/A"}`);
    output.push(`  Data type: ${result.data_type || "N/A"}`);
    output.push(`  When to use: ${result.when_to_use || "N/A"}`);
    output.push(`  When to avoid: ${result.when_to_avoid || "N/A"}`);
    output.push(`  Max categories: ${result.max_categories || "N/A"}`);
    output.push(`  Slide context: ${result.slide_context || "N/A"}`);
    output.push(`  CSS: ${result.css_implementation || "N/A"}`);
    output.push(`  Accessibility: ${result.accessibility_notes || "N/A"}`);
  }

  return output.join("\n");
}

function formatContext(context: Record<string, any>): string {
  const output: string[] = [];
  output.push(`\n=== CONTEXTUAL RECOMMENDATIONS ===`);
  output.push(`Inferred Goal: ${context.inferred_goal || "N/A"}`);
  output.push(`Position: Slide ${context.slide_position} of ${context.total_slides}`);

  if (context.recommended_layout) {
    output.push(`\nLayout: ${context.recommended_layout}`);
    output.push(`   Direction: ${context.layout_direction || "N/A"}`);
    output.push(`   Visual Weight: ${context.visual_weight || "N/A"}`);
  }

  if (context.typography) {
    const typo = context.typography;
    output.push(`\nTypography:`);
    output.push(`   Primary: ${typo.primary_size || "N/A"}`);
    output.push(`   Secondary: ${typo.secondary_size || "N/A"}`);
    output.push(`   Contrast: ${typo.weight_contrast || "N/A"}`);
  }

  if (context.color_treatment) {
    const color = context.color_treatment;
    output.push(`\nColor Treatment:`);
    output.push(`   Background: ${color.background || "N/A"}`);
    output.push(`   Text: ${color.text_color || "N/A"}`);
    output.push(`   Accent: ${color.accent_usage || "N/A"}`);
  }

  if (context.should_break_pattern) {
    output.push(`\nPattern Break: YES (use contrasting layout)`);
  }

  if (context.should_use_full_bleed) {
    output.push(`\nFull Bleed: Recommended for emotional impact`);
  }

  if (context.use_background_image && context.background) {
    const bg = context.background;
    output.push(`\nBackground Image:`);
    output.push(`   Category: ${bg.image_category || "N/A"}`);
    output.push(`   Overlay: ${bg.overlay_style || "N/A"}`);
    output.push(`   Keywords: ${bg.search_keywords || "N/A"}`);
  }

  output.push(`\nAnimation: ${context.animation_class || "animate-fade-up"}`);

  return output.join("\n");
}

function parseArgs(argv: string[]): {
  query: string;
  domain?: string;
  maxResults: number;
  all: boolean;
  json: boolean;
  context: boolean;
  position: number;
  total: number;
  prevEmotion?: string;
} {
  const args = argv.slice(2);
  let query = "";
  let domain: string | undefined;
  let maxResults = 3;
  let all = false;
  let json = false;
  let context = false;
  let position = 1;
  let total = 9;
  let prevEmotion: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "-d" || arg === "--domain") {
      domain = args[++i];
    } else if (arg === "-n" || arg === "--max-results") {
      maxResults = parseInt(args[++i], 10);
    } else if (arg === "--all") {
      all = true;
    } else if (arg === "--json") {
      json = true;
    } else if (arg === "--context") {
      context = true;
    } else if (arg === "--position") {
      position = parseInt(args[++i], 10);
    } else if (arg === "--total") {
      total = parseInt(args[++i], 10);
    } else if (arg === "--prev-emotion") {
      prevEmotion = args[++i];
    } else if (!arg.startsWith("-")) {
      query = arg;
    }
  }

  return { query, domain, maxResults, all, json, context, position, total, prevEmotion };
}

function printHelp(): void {
  console.log(`
Usage: search-slides.ts <query> [options]

Options:
  -d, --domain <domain>     Specific domain (${AVAILABLE_DOMAINS.join(", ")})
  -n, --max-results <n>     Maximum results (default: 3)
  --all                     Search across all domains
  --json                    Output as JSON

Contextual Search (Premium System):
  --context                 Use contextual search with recommendations
  --position <n>            Slide position in deck (1-based, default: 1)
  --total <n>               Total slides in deck (default: 9)
  --prev-emotion <emotion>  Previous slide's emotion for contrast

Examples:
  search-slides.ts "investor pitch"
  search-slides.ts "funnel conversion" -d chart
  search-slides.ts "headline hook" -d copy
  search-slides.ts "two column" -d layout
  search-slides.ts "startup funding" --all
  search-slides.ts "metrics dashboard" --json
  search-slides.ts "problem slide" --context --position 2 --total 9
  search-slides.ts "cta" --context --position 9 --total 9 --prev-emotion frustration
`);
}

function main(): void {
  const opts = parseArgs(process.argv);

  if (!opts.query) {
    printHelp();
    return;
  }

  // Contextual search mode
  if (opts.context) {
    const result = searchWithContext(opts.query, opts.position, opts.total, opts.prevEmotion);

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(formatContext(result.context));

      // Also show base search results
      if (result.base_results && Object.keys(result.base_results).length > 0) {
        console.log("\n\n=== RELATED SEARCH RESULTS ===");
        for (const [domain, data] of Object.entries(result.base_results)) {
          console.log(`\n--- ${domain.toUpperCase()} ---`);
          for (const item of data.results) {
            console.log(formatResult(item, domain));
            console.log();
          }
        }
      }
    }
    return;
  }

  if (opts.all) {
    const results = searchAll(opts.query, opts.maxResults);

    if (opts.json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      if (Object.keys(results).length === 0) {
        console.log(`No results found for: ${opts.query}`);
        return;
      }

      for (const [domain, data] of Object.entries(results)) {
        console.log(`\n=== ${domain.toUpperCase()} ===`);
        console.log(`File: ${data.file}`);
        console.log(`Results: ${data.count}`);
        console.log();
        for (const result of data.results) {
          console.log(formatResult(result, domain));
          console.log();
        }
      }
    }
  } else {
    const result = search(opts.query, opts.domain, opts.maxResults);

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      if (result.error) {
        console.log(`Error: ${result.error}`);
        return;
      }

      console.log(`Domain: ${result.domain}`);
      console.log(`Query: ${result.query}`);
      console.log(`File: ${result.file}`);
      console.log(`Results: ${result.count}`);
      console.log();

      if (result.count === 0) {
        console.log("No matching results found.");
        return;
      }

      result.results.forEach((item, i) => {
        console.log(`--- Result ${i + 1} ---`);
        console.log(formatResult(item, result.domain));
        console.log();
      });
    }
  }
}

main();
