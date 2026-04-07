#!/usr/bin/env node
/**
 * Design System Generator - Aggregates search results and applies reasoning
 * to generate comprehensive design system recommendations.
 *
 * Usage:
 *     import { generate_design_system } from "./design_system";
 *     const result = generate_design_system("SaaS dashboard", "My Project");
 *
 *     // With persistence (Master + Overrides pattern)
 *     generate_design_system("SaaS dashboard", "My Project", "ascii", true);
 *     generate_design_system("SaaS dashboard", "My Project", "ascii", true, "dashboard");
 */

import * as fs from "fs";
import * as path from "path";
import { search, DATA_DIR, SearchResult } from "./core";

// ============ TYPES ============

interface ReasoningRule {
  UI_Category?: string;
  Recommended_Pattern?: string;
  Style_Priority?: string;
  Color_Mood?: string;
  Typography_Mood?: string;
  Key_Effects?: string;
  Anti_Patterns?: string;
  Decision_Rules?: string;
  Severity?: string;
  [key: string]: string | undefined;
}

interface AppliedReasoning {
  pattern: string;
  style_priority: string[];
  color_mood: string;
  typography_mood: string;
  key_effects: string;
  anti_patterns: string;
  decision_rules: Record<string, unknown>;
  severity: string;
}

interface Pattern {
  name: string;
  sections: string;
  cta_placement: string;
  color_strategy: string;
  conversion: string;
}

interface Style {
  name: string;
  type: string;
  effects: string;
  keywords: string;
  best_for: string;
  performance: string;
  accessibility: string;
  light_mode: string;
  dark_mode: string;
}

interface Colors {
  primary: string;
  on_primary: string;
  secondary: string;
  accent: string;
  background: string;
  foreground: string;
  muted: string;
  border: string;
  destructive: string;
  ring: string;
  notes: string;
  cta: string;
  text: string;
}

interface Typography {
  heading: string;
  body: string;
  mood: string;
  best_for: string;
  google_fonts_url: string;
  css_import: string;
}

interface DesignSystem {
  project_name: string;
  category: string;
  pattern: Pattern;
  style: Style;
  colors: Colors;
  typography: Typography;
  key_effects: string;
  anti_patterns: string;
  decision_rules: Record<string, unknown>;
  severity: string;
}


interface PageOverrides {
  page_type: string;
  layout: Record<string, string>;
  spacing: Record<string, string>;
  typography: Record<string, string>;
  colors: Record<string, string>;
  components: string[];
  unique_components: string[];
  recommendations: string[];
}

interface PersistResult {
  status: string;
  design_system_dir: string;
  created_files: string[];
}

// ============ CONFIGURATION ============
const REASONING_FILE = "ui-reasoning.csv";

const SEARCH_CONFIG: Record<string, { max_results: number }> = {
  product: { max_results: 1 },
  style: { max_results: 3 },
  color: { max_results: 2 },
  landing: { max_results: 2 },
  typography: { max_results: 2 },
};

// ============ CSV HELPER ============

function _load_csv(filepath: string): Record<string, string>[] {
  if (!fs.existsSync(filepath)) {
    return [];
  }
  const content = fs.readFileSync(filepath, "utf-8");
  const lines = content.split("\n");
  if (lines.length === 0) return [];

  // Parse header
  const headers = _parse_csv_line(lines[0]);
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const values = _parse_csv_line(line);
    const row: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = values[j] || "";
    }
    rows.push(row);
  }
  return rows;
}

function _parse_csv_line(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        result.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
  }
  result.push(current.trim());
  return result;
}

// ============ DESIGN SYSTEM GENERATOR ============

class DesignSystemGenerator {
  private reasoning_data: ReasoningRule[];

  constructor() {
    this.reasoning_data = this._load_reasoning();
  }

  private _load_reasoning(): ReasoningRule[] {
    const filepath = path.join(DATA_DIR, REASONING_FILE);
    return _load_csv(filepath) as ReasoningRule[];
  }

  private _multi_domain_search(
    query: string,
    style_priority: string[] | null = null
  ): Record<string, SearchResult> {
    const results: Record<string, SearchResult> = {};
    for (const [domain, config] of Object.entries(SEARCH_CONFIG)) {
      if (domain === "style" && style_priority && style_priority.length > 0) {
        const priority_query = style_priority.slice(0, 2).join(" ");
        const combined_query = `${query} ${priority_query}`;
        results[domain] = search(combined_query, domain, config.max_results);
      } else {
        results[domain] = search(query, domain, config.max_results);
      }
    }
    return results;
  }

  private _find_reasoning_rule(category: string): ReasoningRule {
    const category_lower = category.toLowerCase();

    // Try exact match first
    for (const rule of this.reasoning_data) {
      if ((rule.UI_Category || "").toLowerCase() === category_lower) {
        return rule;
      }
    }

    // Try partial match
    for (const rule of this.reasoning_data) {
      const ui_cat = (rule.UI_Category || "").toLowerCase();
      if (ui_cat.includes(category_lower) || category_lower.includes(ui_cat)) {
        return rule;
      }
    }

    // Try keyword match
    for (const rule of this.reasoning_data) {
      const ui_cat = (rule.UI_Category || "").toLowerCase();
      const keywords = ui_cat.replace(/\//g, " ").replace(/-/g, " ").split(/\s+/);
      if (keywords.some((kw) => category_lower.includes(kw))) {
        return rule;
      }
    }

    return {};
  }

  private _apply_reasoning(
    category: string,
    _search_results: Record<string, unknown>
  ): AppliedReasoning {
    const rule = this._find_reasoning_rule(category);

    if (!rule || Object.keys(rule).length === 0) {
      return {
        pattern: "Hero + Features + CTA",
        style_priority: ["Minimalism", "Flat Design"],
        color_mood: "Professional",
        typography_mood: "Clean",
        key_effects: "Subtle hover transitions",
        anti_patterns: "",
        decision_rules: {},
        severity: "MEDIUM",
      };
    }

    // Parse decision rules JSON
    let decision_rules: Record<string, unknown> = {};
    try {
      decision_rules = JSON.parse(rule.Decision_Rules || "{}");
    } catch {
      // ignore parse errors
    }

    return {
      pattern: rule.Recommended_Pattern || "",
      style_priority: (rule.Style_Priority || "")
        .split("+")
        .map((s) => s.trim()),
      color_mood: rule.Color_Mood || "",
      typography_mood: rule.Typography_Mood || "",
      key_effects: rule.Key_Effects || "",
      anti_patterns: rule.Anti_Patterns || "",
      decision_rules,
      severity: rule.Severity || "MEDIUM",
    };
  }

  private _select_best_match(
    results: Record<string, string>[],
    priority_keywords: string[]
  ): Record<string, string> {
    if (!results || results.length === 0) {
      return {};
    }

    if (!priority_keywords || priority_keywords.length === 0) {
      return results[0];
    }

    // First: try exact style name match
    for (const priority of priority_keywords) {
      const priority_lower = priority.toLowerCase().trim();
      for (const result of results) {
        const style_name = (result["Style Category"] || "").toLowerCase();
        if (
          priority_lower.includes(style_name) ||
          style_name.includes(priority_lower)
        ) {
          return result;
        }
      }
    }

    // Second: score by keyword match in all fields
    const scored: [number, Record<string, string>][] = [];
    for (const result of results) {
      const result_str = JSON.stringify(result).toLowerCase();
      let score = 0;
      for (const kw of priority_keywords) {
        const kw_lower = kw.toLowerCase().trim();
        // Higher score for style name match
        if ((result["Style Category"] || "").toLowerCase().includes(kw_lower)) {
          score += 10;
        } else if ((result["Keywords"] || "").toLowerCase().includes(kw_lower)) {
          score += 3;
        } else if (result_str.includes(kw_lower)) {
          score += 1;
        }
      }
      scored.push([score, result]);
    }

    scored.sort((a, b) => b[0] - a[0]);
    return scored.length > 0 && scored[0][0] > 0 ? scored[0][1] : results[0];
  }

  private _extract_results(
    search_result: SearchResult | undefined
  ): Record<string, string>[] {
    return (search_result?.results as Record<string, string>[]) || [];
  }

  generate(query: string, project_name?: string): DesignSystem {
    // Step 1: First search product to get category
    const product_result = search(query, "product", 1);
    const product_results = product_result.results || [];
    let category = "General";
    if (product_results.length > 0) {
      category = (product_results[0] as Record<string, string>)["Product Type"] || "General";
    }

    // Step 2: Get reasoning rules for this category
    const reasoning = this._apply_reasoning(category, {});
    const style_priority = reasoning.style_priority || [];

    // Step 3: Multi-domain search with style priority hints
    const search_results = this._multi_domain_search(query, style_priority);
    search_results["product"] = product_result;

    // Step 4: Select best matches from each domain using priority
    const style_results = this._extract_results(search_results["style"]);
    const color_results = this._extract_results(search_results["color"]);
    const typography_results = this._extract_results(
      search_results["typography"]
    );
    const landing_results = this._extract_results(search_results["landing"]);

    const best_style = this._select_best_match(
      style_results,
      reasoning.style_priority || []
    );
    const best_color =
      color_results.length > 0 ? color_results[0] : {};
    const best_typography =
      typography_results.length > 0 ? typography_results[0] : {};
    const best_landing =
      landing_results.length > 0 ? landing_results[0] : {};

    // Step 5: Build final recommendation
    const style_effects = best_style["Effects & Animation"] || "";
    const reasoning_effects = reasoning.key_effects || "";
    const combined_effects = style_effects || reasoning_effects;

    return {
      project_name: project_name || query.toUpperCase(),
      category,
      pattern: {
        name:
          best_landing["Pattern Name"] ||
          reasoning.pattern ||
          "Hero + Features + CTA",
        sections: best_landing["Section Order"] || "Hero > Features > CTA",
        cta_placement:
          best_landing["Primary CTA Placement"] || "Above fold",
        color_strategy: best_landing["Color Strategy"] || "",
        conversion: best_landing["Conversion Optimization"] || "",
      },
      style: {
        name: best_style["Style Category"] || "Minimalism",
        type: best_style["Type"] || "General",
        effects: style_effects,
        keywords: best_style["Keywords"] || "",
        best_for: best_style["Best For"] || "",
        performance: best_style["Performance"] || "",
        accessibility: best_style["Accessibility"] || "",
        light_mode: best_style["Light Mode \u2713"] || "",
        dark_mode: best_style["Dark Mode \u2713"] || "",
      },
      colors: {
        primary: best_color["Primary"] || "#2563EB",
        on_primary: best_color["On Primary"] || "",
        secondary: best_color["Secondary"] || "#3B82F6",
        accent: best_color["Accent"] || "#F97316",
        background: best_color["Background"] || "#F8FAFC",
        foreground: best_color["Foreground"] || "#1E293B",
        muted: best_color["Muted"] || "",
        border: best_color["Border"] || "",
        destructive: best_color["Destructive"] || "",
        ring: best_color["Ring"] || "",
        notes: best_color["Notes"] || "",
        // Keep legacy keys for backward compat in MASTER.md
        cta: best_color["Accent"] || "#F97316",
        text: best_color["Foreground"] || "#1E293B",
      },
      typography: {
        heading: best_typography["Heading Font"] || "Inter",
        body: best_typography["Body Font"] || "Inter",
        mood:
          best_typography["Mood/Style Keywords"] ||
          reasoning.typography_mood ||
          "",
        best_for: best_typography["Best For"] || "",
        google_fonts_url: best_typography["Google Fonts URL"] || "",
        css_import: best_typography["CSS Import"] || "",
      },
      key_effects: combined_effects,
      anti_patterns: reasoning.anti_patterns || "",
      decision_rules: reasoning.decision_rules || {},
      severity: reasoning.severity || "MEDIUM",
    };
  }
}

// ============ OUTPUT FORMATTERS ============
const BOX_WIDTH = 90;

function hex_to_ansi(hex_color: string): string {
  if (!hex_color || !hex_color.startsWith("#")) {
    return "";
  }
  const colorterm = process.env.COLORTERM || "";
  if (colorterm !== "truecolor" && colorterm !== "24bit") {
    return "";
  }
  const hex = hex_color.replace("#", "");
  if (hex.length !== 6) {
    return "";
  }
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  return `\x1b[38;2;${r};${g};${b}m\u2588\u2588\x1b[0m `;
}

function ansi_ljust(s: string, width: number): string {
  // eslint-disable-next-line no-control-regex -- intentional ANSI escape stripping
  const visible_len = s.replace(/\u001b\[[0-9;]*m/g, "").length;
  const pad = width - visible_len;
  return s + " ".repeat(Math.max(0, pad));
}

function section_header(name: string, width: number): string {
  const label = `\u2500\u2500\u2500 ${name} `;
  const fill = "\u2500".repeat(width - label.length - 1);
  return `\u251C${label}${fill}\u2524`;
}

function format_ascii_box(design_system: DesignSystem): string {
  const project = design_system.project_name || "PROJECT";
  const pattern = design_system.pattern || ({} as Pattern);
  const style = design_system.style || ({} as Style);
  const colors = design_system.colors || ({} as Colors);
  const typography = design_system.typography || ({} as Typography);
  const effects = design_system.key_effects || "";
  const anti_patterns = design_system.anti_patterns || "";

  function wrap_text(
    text: string,
    prefix: string,
    width: number
  ): string[] {
    if (!text) return [];
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let current_line = prefix;
    for (const word of words) {
      if (current_line.length + word.length + 1 <= width - 2) {
        current_line += (current_line !== prefix ? " " : "") + word;
      } else {
        if (current_line !== prefix) {
          lines.push(current_line);
        }
        current_line = prefix + word;
      }
    }
    if (current_line !== prefix) {
      lines.push(current_line);
    }
    return lines;
  }

  // Build sections from pattern
  const sections = (pattern.sections || "")
    .split(">")
    .map((s) => s.trim())
    .filter((s) => s);

  const lines: string[] = [];
  const w = BOX_WIDTH - 1;

  // Header with double-line box
  lines.push("\u2554" + "\u2550".repeat(w) + "\u2557");
  lines.push(
    ansi_ljust(
      `\u2551  TARGET: ${project} - RECOMMENDED DESIGN SYSTEM`,
      BOX_WIDTH
    ) + "\u2551"
  );
  lines.push("\u255A" + "\u2550".repeat(w) + "\u255D");
  lines.push("\u250C" + "\u2500".repeat(w) + "\u2510");

  // Pattern section
  lines.push(section_header("PATTERN", BOX_WIDTH + 1));
  lines.push(
    `\u2502  Name: ${pattern.name || ""}`.padEnd(BOX_WIDTH) + "\u2502"
  );
  if (pattern.conversion) {
    lines.push(
      `\u2502     Conversion: ${pattern.conversion}`.padEnd(BOX_WIDTH) +
        "\u2502"
    );
  }
  if (pattern.cta_placement) {
    lines.push(
      `\u2502     CTA: ${pattern.cta_placement}`.padEnd(BOX_WIDTH) +
        "\u2502"
    );
  }
  lines.push("\u2502     Sections:".padEnd(BOX_WIDTH) + "\u2502");
  for (let i = 0; i < sections.length; i++) {
    lines.push(
      `\u2502       ${i + 1}. ${sections[i]}`.padEnd(BOX_WIDTH) + "\u2502"
    );
  }

  // Style section
  lines.push(section_header("STYLE", BOX_WIDTH + 1));
  lines.push(
    `\u2502  Name: ${style.name || ""}`.padEnd(BOX_WIDTH) + "\u2502"
  );
  const light = style.light_mode || "";
  const dark = style.dark_mode || "";
  if (light || dark) {
    lines.push(
      `\u2502     Mode Support: Light ${light}  Dark ${dark}`.padEnd(
        BOX_WIDTH
      ) + "\u2502"
    );
  }
  if (style.keywords) {
    for (const line of wrap_text(
      `Keywords: ${style.keywords}`,
      "\u2502     ",
      BOX_WIDTH
    )) {
      lines.push(line.padEnd(BOX_WIDTH) + "\u2502");
    }
  }
  if (style.best_for) {
    for (const line of wrap_text(
      `Best For: ${style.best_for}`,
      "\u2502     ",
      BOX_WIDTH
    )) {
      lines.push(line.padEnd(BOX_WIDTH) + "\u2502");
    }
  }
  if (style.performance || style.accessibility) {
    const perf_a11y = `Performance: ${style.performance || ""} | Accessibility: ${style.accessibility || ""}`;
    lines.push(
      `\u2502     ${perf_a11y}`.padEnd(BOX_WIDTH) + "\u2502"
    );
  }

  // Colors section (extended palette with ANSI swatches)
  lines.push(section_header("COLORS", BOX_WIDTH + 1));
  const color_entries: [string, keyof Colors, string][] = [
    ["Primary", "primary", "--color-primary"],
    ["On Primary", "on_primary", "--color-on-primary"],
    ["Secondary", "secondary", "--color-secondary"],
    ["Accent/CTA", "accent", "--color-accent"],
    ["Background", "background", "--color-background"],
    ["Foreground", "foreground", "--color-foreground"],
    ["Muted", "muted", "--color-muted"],
    ["Border", "border", "--color-border"],
    ["Destructive", "destructive", "--color-destructive"],
    ["Ring", "ring", "--color-ring"],
  ];
  for (const [label, key, css_var] of color_entries) {
    const hex_val = colors[key] || "";
    if (!hex_val) continue;
    const swatch = hex_to_ansi(hex_val);
    const padded_label = (label + ":").padEnd(14);
    const content = `\u2502     ${swatch}${padded_label} ${hex_val.padEnd(10)} (${css_var})`;
    lines.push(ansi_ljust(content, BOX_WIDTH) + "\u2502");
  }
  if (colors.notes) {
    for (const line of wrap_text(
      `Notes: ${colors.notes}`,
      "\u2502     ",
      BOX_WIDTH
    )) {
      lines.push(line.padEnd(BOX_WIDTH) + "\u2502");
    }
  }

  // Typography section
  lines.push(section_header("TYPOGRAPHY", BOX_WIDTH + 1));
  lines.push(
    `\u2502  ${typography.heading || ""} / ${typography.body || ""}`.padEnd(
      BOX_WIDTH
    ) + "\u2502"
  );
  if (typography.mood) {
    for (const line of wrap_text(
      `Mood: ${typography.mood}`,
      "\u2502     ",
      BOX_WIDTH
    )) {
      lines.push(line.padEnd(BOX_WIDTH) + "\u2502");
    }
  }
  if (typography.best_for) {
    for (const line of wrap_text(
      `Best For: ${typography.best_for}`,
      "\u2502     ",
      BOX_WIDTH
    )) {
      lines.push(line.padEnd(BOX_WIDTH) + "\u2502");
    }
  }
  if (typography.google_fonts_url) {
    lines.push(
      `\u2502     Google Fonts: ${typography.google_fonts_url}`.padEnd(
        BOX_WIDTH
      ) + "\u2502"
    );
  }
  if (typography.css_import) {
    lines.push(
      `\u2502     CSS Import: ${typography.css_import.substring(0, 70)}...`.padEnd(
        BOX_WIDTH
      ) + "\u2502"
    );
  }

  // Key Effects section
  if (effects) {
    lines.push(section_header("KEY EFFECTS", BOX_WIDTH + 1));
    for (const line of wrap_text(effects, "\u2502     ", BOX_WIDTH)) {
      lines.push(line.padEnd(BOX_WIDTH) + "\u2502");
    }
  }

  // Anti-patterns section
  if (anti_patterns) {
    lines.push(section_header("AVOID", BOX_WIDTH + 1));
    for (const line of wrap_text(
      anti_patterns,
      "\u2502     ",
      BOX_WIDTH
    )) {
      lines.push(line.padEnd(BOX_WIDTH) + "\u2502");
    }
  }

  // Pre-Delivery Checklist section
  lines.push(section_header("PRE-DELIVERY CHECKLIST", BOX_WIDTH + 1));
  const checklist_items = [
    "[ ] No emojis as icons (use SVG: Heroicons/Lucide)",
    "[ ] cursor-pointer on all clickable elements",
    "[ ] Hover states with smooth transitions (150-300ms)",
    "[ ] Light mode: text contrast 4.5:1 minimum",
    "[ ] Focus states visible for keyboard nav",
    "[ ] prefers-reduced-motion respected",
    "[ ] Responsive: 375px, 768px, 1024px, 1440px",
  ];
  for (const item of checklist_items) {
    lines.push(
      `\u2502     ${item}`.padEnd(BOX_WIDTH) + "\u2502"
    );
  }

  lines.push("\u2514" + "\u2500".repeat(w) + "\u2518");

  return lines.join("\n");
}

function format_markdown(design_system: DesignSystem): string {
  const project = design_system.project_name || "PROJECT";
  const pattern = design_system.pattern || ({} as Pattern);
  const style = design_system.style || ({} as Style);
  const colors = design_system.colors || ({} as Colors);
  const typography = design_system.typography || ({} as Typography);
  const effects = design_system.key_effects || "";
  const anti_patterns = design_system.anti_patterns || "";

  const lines: string[] = [];
  lines.push(`## Design System: ${project}`);
  lines.push("");

  // Pattern section
  lines.push("### Pattern");
  lines.push(`- **Name:** ${pattern.name || ""}`);
  if (pattern.conversion) {
    lines.push(`- **Conversion Focus:** ${pattern.conversion}`);
  }
  if (pattern.cta_placement) {
    lines.push(`- **CTA Placement:** ${pattern.cta_placement}`);
  }
  if (pattern.color_strategy) {
    lines.push(`- **Color Strategy:** ${pattern.color_strategy}`);
  }
  lines.push(`- **Sections:** ${pattern.sections || ""}`);
  lines.push("");

  // Style section
  lines.push("### Style");
  lines.push(`- **Name:** ${style.name || ""}`);
  const light = style.light_mode || "";
  const dark = style.dark_mode || "";
  if (light || dark) {
    lines.push(`- **Mode Support:** Light ${light} | Dark ${dark}`);
  }
  if (style.keywords) {
    lines.push(`- **Keywords:** ${style.keywords}`);
  }
  if (style.best_for) {
    lines.push(`- **Best For:** ${style.best_for}`);
  }
  if (style.performance || style.accessibility) {
    lines.push(
      `- **Performance:** ${style.performance || ""} | **Accessibility:** ${style.accessibility || ""}`
    );
  }
  lines.push("");

  // Colors section (extended palette)
  lines.push("### Colors");
  lines.push("| Role | Hex | CSS Variable |");
  lines.push("|------|-----|--------------|");
  const md_color_entries: [string, keyof Colors, string][] = [
    ["Primary", "primary", "--color-primary"],
    ["On Primary", "on_primary", "--color-on-primary"],
    ["Secondary", "secondary", "--color-secondary"],
    ["Accent/CTA", "accent", "--color-accent"],
    ["Background", "background", "--color-background"],
    ["Foreground", "foreground", "--color-foreground"],
    ["Muted", "muted", "--color-muted"],
    ["Border", "border", "--color-border"],
    ["Destructive", "destructive", "--color-destructive"],
    ["Ring", "ring", "--color-ring"],
  ];
  for (const [label, key, css_var] of md_color_entries) {
    const hex_val = colors[key] || "";
    if (hex_val) {
      lines.push(`| ${label} | \`${hex_val}\` | \`${css_var}\` |`);
    }
  }
  if (colors.notes) {
    lines.push(`\n*Notes: ${colors.notes}*`);
  }
  lines.push("");

  // Typography section
  lines.push("### Typography");
  lines.push(`- **Heading:** ${typography.heading || ""}`);
  lines.push(`- **Body:** ${typography.body || ""}`);
  if (typography.mood) {
    lines.push(`- **Mood:** ${typography.mood}`);
  }
  if (typography.best_for) {
    lines.push(`- **Best For:** ${typography.best_for}`);
  }
  if (typography.google_fonts_url) {
    lines.push(`- **Google Fonts:** ${typography.google_fonts_url}`);
  }
  if (typography.css_import) {
    lines.push("- **CSS Import:**");
    lines.push("```css");
    lines.push(typography.css_import);
    lines.push("```");
  }
  lines.push("");

  // Key Effects section
  if (effects) {
    lines.push("### Key Effects");
    lines.push(effects);
    lines.push("");
  }

  // Anti-patterns section
  if (anti_patterns) {
    lines.push("### Avoid (Anti-patterns)");
    lines.push("- " + anti_patterns.replace(/ \+ /g, "\n- "));
    lines.push("");
  }

  // Pre-Delivery Checklist section
  lines.push("### Pre-Delivery Checklist");
  lines.push("- [ ] No emojis as icons (use SVG: Heroicons/Lucide)");
  lines.push("- [ ] cursor-pointer on all clickable elements");
  lines.push("- [ ] Hover states with smooth transitions (150-300ms)");
  lines.push("- [ ] Light mode: text contrast 4.5:1 minimum");
  lines.push("- [ ] Focus states visible for keyboard nav");
  lines.push("- [ ] prefers-reduced-motion respected");
  lines.push("- [ ] Responsive: 375px, 768px, 1024px, 1440px");
  lines.push("");

  return lines.join("\n");
}

// ============ MAIN ENTRY POINT ============

export function generate_design_system(
  query: string,
  project_name?: string,
  output_format: string = "ascii",
  persist: boolean = false,
  page?: string,
  output_dir?: string
): string {
  const generator = new DesignSystemGenerator();
  const design_system = generator.generate(query, project_name);

  // Persist to files if requested
  if (persist) {
    persist_design_system(design_system, page, output_dir, query);
  }

  if (output_format === "markdown") {
    return format_markdown(design_system);
  }
  return format_ascii_box(design_system);
}

// ============ PERSISTENCE FUNCTIONS ============

export function persist_design_system(
  design_system: DesignSystem,
  page?: string,
  output_dir?: string,
  page_query?: string
): PersistResult {
  const base_dir = output_dir || process.cwd();

  // Use project name for project-specific folder
  const project_name = design_system.project_name || "default";
  const project_slug = project_name.toLowerCase().replace(/ /g, "-");

  const design_system_dir = path.join(base_dir, "design-system", project_slug);
  const pages_dir = path.join(design_system_dir, "pages");

  const created_files: string[] = [];

  // Create directories
  fs.mkdirSync(design_system_dir, { recursive: true });
  fs.mkdirSync(pages_dir, { recursive: true });

  const master_file = path.join(design_system_dir, "MASTER.md");

  // Generate and write MASTER.md
  const master_content = format_master_md(design_system);
  fs.writeFileSync(master_file, master_content, "utf-8");
  created_files.push(master_file);

  // If page is specified, create page override file with intelligent content
  if (page) {
    const page_file = path.join(
      pages_dir,
      `${page.toLowerCase().replace(/ /g, "-")}.md`
    );
    const page_content = format_page_override_md(design_system, page, page_query);
    fs.writeFileSync(page_file, page_content, "utf-8");
    created_files.push(page_file);
  }

  return {
    status: "success",
    design_system_dir,
    created_files,
  };
}

function format_master_md(design_system: DesignSystem): string {
  const project = design_system.project_name || "PROJECT";
  const pattern = design_system.pattern || ({} as Pattern);
  const style = design_system.style || ({} as Style);
  const colors = design_system.colors || ({} as Colors);
  const typography = design_system.typography || ({} as Typography);
  const effects = design_system.key_effects || "";
  const anti_patterns = design_system.anti_patterns || "";

  const timestamp = new Date()
    .toISOString()
    .replace("T", " ")
    .substring(0, 19);

  const lines: string[] = [];

  // Logic header
  lines.push("# Design System Master File");
  lines.push("");
  lines.push(
    "> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`."
  );
  lines.push(
    "> If that file exists, its rules **override** this Master file."
  );
  lines.push("> If not, strictly follow the rules below.");
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push(`**Project:** ${project}`);
  lines.push(`**Generated:** ${timestamp}`);
  lines.push(`**Category:** ${design_system.category || "General"}`);
  lines.push("");
  lines.push("---");
  lines.push("");

  // Global Rules section
  lines.push("## Global Rules");
  lines.push("");

  // Color Palette
  lines.push("### Color Palette");
  lines.push("");
  lines.push("| Role | Hex | CSS Variable |");
  lines.push("|------|-----|--------------|");
  const master_color_entries: [string, keyof Colors, string][] = [
    ["Primary", "primary", "--color-primary"],
    ["On Primary", "on_primary", "--color-on-primary"],
    ["Secondary", "secondary", "--color-secondary"],
    ["Accent/CTA", "accent", "--color-accent"],
    ["Background", "background", "--color-background"],
    ["Foreground", "foreground", "--color-foreground"],
    ["Muted", "muted", "--color-muted"],
    ["Border", "border", "--color-border"],
    ["Destructive", "destructive", "--color-destructive"],
    ["Ring", "ring", "--color-ring"],
  ];
  for (const [label, key, css_var] of master_color_entries) {
    const hex_val = colors[key] || "";
    if (hex_val) {
      lines.push(`| ${label} | \`${hex_val}\` | \`${css_var}\` |`);
    }
  }
  lines.push("");
  if (colors.notes) {
    lines.push(`**Color Notes:** ${colors.notes}`);
    lines.push("");
  }

  // Typography
  lines.push("### Typography");
  lines.push("");
  lines.push(`- **Heading Font:** ${typography.heading || "Inter"}`);
  lines.push(`- **Body Font:** ${typography.body || "Inter"}`);
  if (typography.mood) {
    lines.push(`- **Mood:** ${typography.mood}`);
  }
  if (typography.google_fonts_url) {
    lines.push(
      `- **Google Fonts:** [${typography.heading || ""} + ${typography.body || ""}](${typography.google_fonts_url})`
    );
  }
  lines.push("");
  if (typography.css_import) {
    lines.push("**CSS Import:**");
    lines.push("```css");
    lines.push(typography.css_import);
    lines.push("```");
    lines.push("");
  }

  // Spacing Variables
  lines.push("### Spacing Variables");
  lines.push("");
  lines.push("| Token | Value | Usage |");
  lines.push("|-------|-------|-------|");
  lines.push("| `--space-xs` | `4px` / `0.25rem` | Tight gaps |");
  lines.push("| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |");
  lines.push("| `--space-md` | `16px` / `1rem` | Standard padding |");
  lines.push("| `--space-lg` | `24px` / `1.5rem` | Section padding |");
  lines.push("| `--space-xl` | `32px` / `2rem` | Large gaps |");
  lines.push("| `--space-2xl` | `48px` / `3rem` | Section margins |");
  lines.push("| `--space-3xl` | `64px` / `4rem` | Hero padding |");
  lines.push("");

  // Shadow Depths
  lines.push("### Shadow Depths");
  lines.push("");
  lines.push("| Level | Value | Usage |");
  lines.push("|-------|-------|-------|");
  lines.push(
    "| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | Subtle lift |"
  );
  lines.push(
    "| `--shadow-md` | `0 4px 6px rgba(0,0,0,0.1)` | Cards, buttons |"
  );
  lines.push(
    "| `--shadow-lg` | `0 10px 15px rgba(0,0,0,0.1)` | Modals, dropdowns |"
  );
  lines.push(
    "| `--shadow-xl` | `0 20px 25px rgba(0,0,0,0.15)` | Hero images, featured cards |"
  );
  lines.push("");

  // Component Specs section
  lines.push("---");
  lines.push("");
  lines.push("## Component Specs");
  lines.push("");

  // Buttons
  lines.push("### Buttons");
  lines.push("");
  lines.push("```css");
  lines.push("/* Primary Button */");
  lines.push(".btn-primary {");
  lines.push(`  background: ${colors.cta || "#F97316"};`);
  lines.push("  color: white;");
  lines.push("  padding: 12px 24px;");
  lines.push("  border-radius: 8px;");
  lines.push("  font-weight: 600;");
  lines.push("  transition: all 200ms ease;");
  lines.push("  cursor: pointer;");
  lines.push("}");
  lines.push("");
  lines.push(".btn-primary:hover {");
  lines.push("  opacity: 0.9;");
  lines.push("  transform: translateY(-1px);");
  lines.push("}");
  lines.push("");
  lines.push("/* Secondary Button */");
  lines.push(".btn-secondary {");
  lines.push("  background: transparent;");
  lines.push(`  color: ${colors.primary || "#2563EB"};`);
  lines.push(`  border: 2px solid ${colors.primary || "#2563EB"};`);
  lines.push("  padding: 12px 24px;");
  lines.push("  border-radius: 8px;");
  lines.push("  font-weight: 600;");
  lines.push("  transition: all 200ms ease;");
  lines.push("  cursor: pointer;");
  lines.push("}");
  lines.push("```");
  lines.push("");

  // Cards
  lines.push("### Cards");
  lines.push("");
  lines.push("```css");
  lines.push(".card {");
  lines.push(`  background: ${colors.background || "#FFFFFF"};`);
  lines.push("  border-radius: 12px;");
  lines.push("  padding: 24px;");
  lines.push("  box-shadow: var(--shadow-md);");
  lines.push("  transition: all 200ms ease;");
  lines.push("  cursor: pointer;");
  lines.push("}");
  lines.push("");
  lines.push(".card:hover {");
  lines.push("  box-shadow: var(--shadow-lg);");
  lines.push("  transform: translateY(-2px);");
  lines.push("}");
  lines.push("```");
  lines.push("");

  // Inputs
  lines.push("### Inputs");
  lines.push("");
  lines.push("```css");
  lines.push(".input {");
  lines.push("  padding: 12px 16px;");
  lines.push("  border: 1px solid #E2E8F0;");
  lines.push("  border-radius: 8px;");
  lines.push("  font-size: 16px;");
  lines.push("  transition: border-color 200ms ease;");
  lines.push("}");
  lines.push("");
  lines.push(".input:focus {");
  lines.push(`  border-color: ${colors.primary || "#2563EB"};`);
  lines.push("  outline: none;");
  lines.push(`  box-shadow: 0 0 0 3px ${colors.primary || "#2563EB"}20;`);
  lines.push("}");
  lines.push("```");
  lines.push("");

  // Modals
  lines.push("### Modals");
  lines.push("");
  lines.push("```css");
  lines.push(".modal-overlay {");
  lines.push("  background: rgba(0, 0, 0, 0.5);");
  lines.push("  backdrop-filter: blur(4px);");
  lines.push("}");
  lines.push("");
  lines.push(".modal {");
  lines.push("  background: white;");
  lines.push("  border-radius: 16px;");
  lines.push("  padding: 32px;");
  lines.push("  box-shadow: var(--shadow-xl);");
  lines.push("  max-width: 500px;");
  lines.push("  width: 90%;");
  lines.push("}");
  lines.push("```");
  lines.push("");

  // Style section
  lines.push("---");
  lines.push("");
  lines.push("## Style Guidelines");
  lines.push("");
  lines.push(`**Style:** ${style.name || "Minimalism"}`);
  lines.push("");
  if (style.keywords) {
    lines.push(`**Keywords:** ${style.keywords}`);
    lines.push("");
  }
  if (style.best_for) {
    lines.push(`**Best For:** ${style.best_for}`);
    lines.push("");
  }
  if (effects) {
    lines.push(`**Key Effects:** ${effects}`);
    lines.push("");
  }

  // Layout Pattern
  lines.push("### Page Pattern");
  lines.push("");
  lines.push(`**Pattern Name:** ${pattern.name || ""}`);
  lines.push("");
  if (pattern.conversion) {
    lines.push(`- **Conversion Strategy:** ${pattern.conversion}`);
  }
  if (pattern.cta_placement) {
    lines.push(`- **CTA Placement:** ${pattern.cta_placement}`);
  }
  lines.push(`- **Section Order:** ${pattern.sections || ""}`);
  lines.push("");

  // Anti-Patterns section
  lines.push("---");
  lines.push("");
  lines.push("## Anti-Patterns (Do NOT Use)");
  lines.push("");
  if (anti_patterns) {
    const anti_list = anti_patterns.split("+").map((a) => a.trim());
    for (const anti of anti_list) {
      if (anti) {
        lines.push(`- \u274C ${anti}`);
      }
    }
  }
  lines.push("");
  lines.push("### Additional Forbidden Patterns");
  lines.push("");
  lines.push(
    "- \u274C **Emojis as icons** \u2014 Use SVG icons (Heroicons, Lucide, Simple Icons)"
  );
  lines.push(
    "- \u274C **Missing cursor:pointer** \u2014 All clickable elements must have cursor:pointer"
  );
  lines.push(
    "- \u274C **Layout-shifting hovers** \u2014 Avoid scale transforms that shift layout"
  );
  lines.push(
    "- \u274C **Low contrast text** \u2014 Maintain 4.5:1 minimum contrast ratio"
  );
  lines.push(
    "- \u274C **Instant state changes** \u2014 Always use transitions (150-300ms)"
  );
  lines.push(
    "- \u274C **Invisible focus states** \u2014 Focus states must be visible for a11y"
  );
  lines.push("");

  // Pre-Delivery Checklist
  lines.push("---");
  lines.push("");
  lines.push("## Pre-Delivery Checklist");
  lines.push("");
  lines.push("Before delivering any UI code, verify:");
  lines.push("");
  lines.push("- [ ] No emojis used as icons (use SVG instead)");
  lines.push(
    "- [ ] All icons from consistent icon set (Heroicons/Lucide)"
  );
  lines.push("- [ ] `cursor-pointer` on all clickable elements");
  lines.push("- [ ] Hover states with smooth transitions (150-300ms)");
  lines.push("- [ ] Light mode: text contrast 4.5:1 minimum");
  lines.push("- [ ] Focus states visible for keyboard navigation");
  lines.push("- [ ] `prefers-reduced-motion` respected");
  lines.push("- [ ] Responsive: 375px, 768px, 1024px, 1440px");
  lines.push("- [ ] No content hidden behind fixed navbars");
  lines.push("- [ ] No horizontal scroll on mobile");
  lines.push("");

  return lines.join("\n");
}

function format_page_override_md(
  design_system: DesignSystem,
  page_name: string,
  page_query?: string
): string {
  const project = design_system.project_name || "PROJECT";
  const timestamp = new Date()
    .toISOString()
    .replace("T", " ")
    .substring(0, 19);
  const page_title = page_name
    .replace(/-/g, " ")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  // Detect page type and generate intelligent overrides
  const page_overrides = _generate_intelligent_overrides(
    page_name,
    page_query || null,
    design_system
  );

  const lines: string[] = [];

  lines.push(`# ${page_title} Page Overrides`);
  lines.push("");
  lines.push(`> **PROJECT:** ${project}`);
  lines.push(`> **Generated:** ${timestamp}`);
  lines.push(
    `> **Page Type:** ${page_overrides.page_type || "General"}`
  );
  lines.push("");
  lines.push(
    '> \u26A0\uFE0F **IMPORTANT:** Rules in this file **override** the Master file (`design-system/MASTER.md`).'
  );
  lines.push(
    "> Only deviations from the Master are documented here. For all other rules, refer to the Master."
  );
  lines.push("");
  lines.push("---");
  lines.push("");

  // Page-specific rules with actual content
  lines.push("## Page-Specific Rules");
  lines.push("");

  // Layout Overrides
  lines.push("### Layout Overrides");
  lines.push("");
  const layout = page_overrides.layout || {};
  if (Object.keys(layout).length > 0) {
    for (const [key, value] of Object.entries(layout)) {
      lines.push(`- **${key}:** ${value}`);
    }
  } else {
    lines.push("- No overrides \u2014 use Master layout");
  }
  lines.push("");

  // Spacing Overrides
  lines.push("### Spacing Overrides");
  lines.push("");
  const spacing = page_overrides.spacing || {};
  if (Object.keys(spacing).length > 0) {
    for (const [key, value] of Object.entries(spacing)) {
      lines.push(`- **${key}:** ${value}`);
    }
  } else {
    lines.push("- No overrides \u2014 use Master spacing");
  }
  lines.push("");

  // Typography Overrides
  lines.push("### Typography Overrides");
  lines.push("");
  const typo = page_overrides.typography || {};
  if (Object.keys(typo).length > 0) {
    for (const [key, value] of Object.entries(typo)) {
      lines.push(`- **${key}:** ${value}`);
    }
  } else {
    lines.push("- No overrides \u2014 use Master typography");
  }
  lines.push("");

  // Color Overrides
  lines.push("### Color Overrides");
  lines.push("");
  const clrs = page_overrides.colors || {};
  if (Object.keys(clrs).length > 0) {
    for (const [key, value] of Object.entries(clrs)) {
      lines.push(`- **${key}:** ${value}`);
    }
  } else {
    lines.push("- No overrides \u2014 use Master colors");
  }
  lines.push("");

  // Component Overrides
  lines.push("### Component Overrides");
  lines.push("");
  const components = page_overrides.components || [];
  if (components.length > 0) {
    for (const comp of components) {
      lines.push(`- ${comp}`);
    }
  } else {
    lines.push("- No overrides \u2014 use Master component specs");
  }
  lines.push("");

  // Page-Specific Components
  lines.push("---");
  lines.push("");
  lines.push("## Page-Specific Components");
  lines.push("");
  const unique_components = page_overrides.unique_components || [];
  if (unique_components.length > 0) {
    for (const comp of unique_components) {
      lines.push(`- ${comp}`);
    }
  } else {
    lines.push("- No unique components for this page");
  }
  lines.push("");

  // Recommendations
  lines.push("---");
  lines.push("");
  lines.push("## Recommendations");
  lines.push("");
  const recommendations = page_overrides.recommendations || [];
  if (recommendations.length > 0) {
    for (const rec of recommendations) {
      lines.push(`- ${rec}`);
    }
  }
  lines.push("");

  return lines.join("\n");
}

function _generate_intelligent_overrides(
  page_name: string,
  page_query: string | null,
  _design_system: DesignSystem
): PageOverrides {
  const page_lower = page_name.toLowerCase();
  const query_lower = (page_query || "").toLowerCase();
  const combined_context = `${page_lower} ${query_lower}`;

  // Search across multiple domains for page-specific guidance
  const style_search = search(combined_context, "style", 1);
  const ux_search = search(combined_context, "ux", 3);
  const landing_search = search(combined_context, "landing", 1);

  // Extract results from search response
  const style_results = (style_search.results || []) as Record<string, string>[];
  const ux_results = (ux_search.results || []) as Record<string, string>[];
  const landing_results = (landing_search.results || []) as Record<string, string>[];

  // Detect page type from search results or context
  const page_type = _detect_page_type(combined_context, style_results);

  // Build overrides from search results
  const layout: Record<string, string> = {};
  const spacing: Record<string, string> = {};
  const typography: Record<string, string> = {};
  const colors: Record<string, string> = {};
  const components: string[] = [];
  const unique_components: string[] = [];
  let recommendations: string[] = [];

  // Extract style-based overrides
  if (style_results.length > 0) {
    const sty = style_results[0];
    const keywords = (sty["Keywords"] || "").toLowerCase();
    const effects = sty["Effects & Animation"] || "";

    // Infer layout from style keywords
    if (
      ["data", "dense", "dashboard", "grid"].some((kw) =>
        keywords.includes(kw)
      )
    ) {
      layout["Max Width"] = "1400px or full-width";
      layout["Grid"] = "12-column grid for data flexibility";
      spacing["Content Density"] =
        "High \u2014 optimize for information display";
    } else if (
      ["minimal", "simple", "clean", "single"].some((kw) =>
        keywords.includes(kw)
      )
    ) {
      layout["Max Width"] = "800px (narrow, focused)";
      layout["Layout"] = "Single column, centered";
      spacing["Content Density"] = "Low \u2014 focus on clarity";
    } else {
      layout["Max Width"] = "1200px (standard)";
      layout["Layout"] = "Full-width sections, centered content";
    }

    if (effects) {
      recommendations.push(`Effects: ${effects}`);
    }
  }

  // Extract UX guidelines as recommendations
  for (const ux of ux_results) {
    const category = ux["Category"] || "";
    const do_text = ux["Do"] || "";
    const dont_text = ux["Don't"] || "";
    if (do_text) {
      recommendations.push(`${category}: ${do_text}`);
    }
    if (dont_text) {
      components.push(`Avoid: ${dont_text}`);
    }
  }

  // Extract landing pattern info for section structure
  if (landing_results.length > 0) {
    const landing = landing_results[0];
    const sections = landing["Section Order"] || "";
    const cta_placement = landing["Primary CTA Placement"] || "";
    const color_strategy = landing["Color Strategy"] || "";

    if (sections) {
      layout["Sections"] = sections;
    }
    if (cta_placement) {
      recommendations.push(`CTA Placement: ${cta_placement}`);
    }
    if (color_strategy) {
      colors["Strategy"] = color_strategy;
    }
  }

  // Add page-type specific defaults if no search results
  if (Object.keys(layout).length === 0) {
    layout["Max Width"] = "1200px";
    layout["Layout"] = "Responsive grid";
  }

  if (recommendations.length === 0) {
    recommendations = [
      "Refer to MASTER.md for all design rules",
      "Add specific overrides as needed for this page",
    ];
  }

  return {
    page_type,
    layout,
    spacing,
    typography,
    colors,
    components,
    unique_components,
    recommendations,
  };
}

function _detect_page_type(
  context: string,
  style_results: Record<string, string>[]
): string {
  const context_lower = context.toLowerCase();

  const page_patterns: [string[], string][] = [
    [
      [
        "dashboard", "admin", "analytics", "data", "metrics", "stats",
        "monitor", "overview",
      ],
      "Dashboard / Data View",
    ],
    [
      ["checkout", "payment", "cart", "purchase", "order", "billing"],
      "Checkout / Payment",
    ],
    [
      ["settings", "profile", "account", "preferences", "config"],
      "Settings / Profile",
    ],
    [
      ["landing", "marketing", "homepage", "hero", "home", "promo"],
      "Landing / Marketing",
    ],
    [
      ["login", "signin", "signup", "register", "auth", "password"],
      "Authentication",
    ],
    [
      ["pricing", "plans", "subscription", "tiers", "packages"],
      "Pricing / Plans",
    ],
    [
      ["blog", "article", "post", "news", "content", "story"],
      "Blog / Article",
    ],
    [
      ["product", "item", "detail", "pdp", "shop", "store"],
      "Product Detail",
    ],
    [
      ["search", "results", "browse", "filter", "catalog", "list"],
      "Search Results",
    ],
    [["empty", "404", "error", "not found", "zero"], "Empty State"],
  ];

  for (const [keywords, page_type] of page_patterns) {
    if (keywords.some((kw) => context_lower.includes(kw))) {
      return page_type;
    }
  }

  // Fallback: try to infer from style results
  if (style_results.length > 0) {
    const best_for = (style_results[0]["Best For"] || "").toLowerCase();

    if (best_for.includes("dashboard") || best_for.includes("data")) {
      return "Dashboard / Data View";
    } else if (
      best_for.includes("landing") ||
      best_for.includes("marketing")
    ) {
      return "Landing / Marketing";
    }
  }

  return "General";
}

// ============ CLI SUPPORT ============

const isMain =
  typeof require !== "undefined" &&
  require.main === module;

if (isMain) {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    console.log("Usage: design_system.ts <query> [--project-name <name>] [--format ascii|markdown]");
    process.exit(0);
  }

  let query = "";
  let project_name: string | undefined;
  let output_format = "ascii";

  let i = 0;
  while (i < args.length) {
    if (args[i] === "--project-name" || args[i] === "-p") {
      project_name = args[i + 1];
      i += 2;
    } else if (args[i] === "--format" || args[i] === "-f") {
      output_format = args[i + 1];
      i += 2;
    } else {
      query = args[i];
      i++;
    }
  }

  if (query) {
    const result = generate_design_system(query, project_name, output_format);
    console.log(result);
  }
}
