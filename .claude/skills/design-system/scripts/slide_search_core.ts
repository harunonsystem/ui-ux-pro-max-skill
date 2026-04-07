#!/usr/bin/env npx tsx
// -*- coding: utf-8 -*-
/**
 * Slide Search Core - BM25 search engine for slide design databases
 */

import * as fs from "fs";
import * as path from "path";

// ============ CONFIGURATION ============
const DATA_DIR = path.join(__dirname, "..", "data");
const MAX_RESULTS = 3;

interface CsvDomainConfig {
  file: string;
  search_cols: string[];
  output_cols: string[];
}

const CSV_CONFIG: Record<string, CsvDomainConfig> = {
  strategy: {
    file: "slide-strategies.csv",
    search_cols: ["strategy_name", "keywords", "goal", "audience", "narrative_arc"],
    output_cols: [
      "strategy_name",
      "keywords",
      "slide_count",
      "structure",
      "goal",
      "audience",
      "tone",
      "narrative_arc",
      "sources",
    ],
  },
  layout: {
    file: "slide-layouts.csv",
    search_cols: ["layout_name", "keywords", "use_case", "recommended_for"],
    output_cols: [
      "layout_name",
      "keywords",
      "use_case",
      "content_zones",
      "visual_weight",
      "cta_placement",
      "recommended_for",
      "avoid_for",
      "css_structure",
    ],
  },
  copy: {
    file: "slide-copy.csv",
    search_cols: ["formula_name", "keywords", "use_case", "emotion_trigger", "slide_type"],
    output_cols: [
      "formula_name",
      "keywords",
      "components",
      "use_case",
      "example_template",
      "emotion_trigger",
      "slide_type",
      "source",
    ],
  },
  chart: {
    file: "slide-charts.csv",
    search_cols: ["chart_type", "keywords", "best_for", "when_to_use", "slide_context"],
    output_cols: [
      "chart_type",
      "keywords",
      "best_for",
      "data_type",
      "when_to_use",
      "when_to_avoid",
      "max_categories",
      "slide_context",
      "css_implementation",
      "accessibility_notes",
    ],
  },
};

export const AVAILABLE_DOMAINS = Object.keys(CSV_CONFIG);

// ============ SIMPLE CSV PARSER ============
function parseCsv(content: string): Record<string, string>[] {
  const lines = content.split("\n");
  if (lines.length < 2) return [];

  // Parse header
  const headers = parseCsvLine(lines[0]);
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const values = parseCsvLine(line);
    const row: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = values[j] || "";
    }
    rows.push(row);
  }
  return rows;
}

function parseCsvLine(line: string): string[] {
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

// ============ BM25 IMPLEMENTATION ============
export class BM25 {
  private k1: number;
  private b: number;
  private corpus: string[][] = [];
  private docLengths: number[] = [];
  private avgdl = 0;
  private idf: Record<string, number> = {};
  private docFreqs: Record<string, number> = {};
  private N = 0;

  constructor(k1 = 1.5, b = 0.75) {
    this.k1 = k1;
    this.b = b;
  }

  /** Lowercase, split, remove punctuation, filter short words */
  tokenize(text: string): string[] {
    const cleaned = String(text)
      .toLowerCase()
      .replace(/[^\w\s]/g, " ");
    return cleaned.split(/\s+/).filter((w) => w.length > 2);
  }

  /** Build BM25 index from documents */
  fit(documents: string[]): void {
    this.corpus = documents.map((doc) => this.tokenize(doc));
    this.N = this.corpus.length;
    if (this.N === 0) return;

    this.docLengths = this.corpus.map((doc) => doc.length);
    this.avgdl = this.docLengths.reduce((a, b) => a + b, 0) / this.N;

    this.docFreqs = {};
    for (const doc of this.corpus) {
      const seen = new Set<string>();
      for (const word of doc) {
        if (!seen.has(word)) {
          this.docFreqs[word] = (this.docFreqs[word] || 0) + 1;
          seen.add(word);
        }
      }
    }

    this.idf = {};
    for (const [word, freq] of Object.entries(this.docFreqs)) {
      this.idf[word] = Math.log((this.N - freq + 0.5) / (freq + 0.5) + 1);
    }
  }

  /** Score all documents against query */
  score(query: string): [number, number][] {
    const queryTokens = this.tokenize(query);
    const scores: [number, number][] = [];

    for (let idx = 0; idx < this.corpus.length; idx++) {
      const doc = this.corpus[idx];
      let score = 0;
      const docLen = this.docLengths[idx];

      const termFreqs: Record<string, number> = {};
      for (const word of doc) {
        termFreqs[word] = (termFreqs[word] || 0) + 1;
      }

      for (const token of queryTokens) {
        if (token in this.idf) {
          const tf = termFreqs[token] || 0;
          const idfVal = this.idf[token];
          const numerator = tf * (this.k1 + 1);
          const denominator = tf + this.k1 * (1 - this.b + (this.b * docLen) / this.avgdl);
          score += idfVal * (numerator / denominator);
        }
      }

      scores.push([idx, score]);
    }

    return scores.sort((a, b) => b[1] - a[1]);
  }
}

// ============ SEARCH FUNCTIONS ============
function loadCsv(filepath: string): Record<string, string>[] {
  const content = fs.readFileSync(filepath, "utf-8");
  return parseCsv(content);
}

function searchCsv(
  filepath: string,
  searchCols: string[],
  outputCols: string[],
  query: string,
  maxResults: number,
): Record<string, string>[] {
  if (!fs.existsSync(filepath)) return [];

  const data = loadCsv(filepath);

  // Build documents from search columns
  const documents = data.map((row) => searchCols.map((col) => row[col] || "").join(" "));

  // BM25 search
  const bm25 = new BM25();
  bm25.fit(documents);
  const ranked = bm25.score(query);

  // Get top results with score > 0
  const results: Record<string, string>[] = [];
  for (const [idx, score] of ranked.slice(0, maxResults)) {
    if (score > 0) {
      const row = data[idx];
      const result: Record<string, string> = {};
      for (const col of outputCols) {
        if (col in row) result[col] = row[col];
      }
      results.push(result);
    }
  }

  return results;
}

export function detectDomain(query: string): string {
  const queryLower = query.toLowerCase();

  const domainKeywords: Record<string, string[]> = {
    strategy: [
      "pitch",
      "deck",
      "investor",
      "yc",
      "seed",
      "series",
      "demo",
      "sales",
      "webinar",
      "conference",
      "board",
      "qbr",
      "all-hands",
      "duarte",
      "kawasaki",
      "structure",
    ],
    layout: [
      "slide",
      "layout",
      "grid",
      "column",
      "title",
      "hero",
      "section",
      "cta",
      "screenshot",
      "quote",
      "timeline",
      "comparison",
      "pricing",
      "team",
    ],
    copy: [
      "headline",
      "copy",
      "formula",
      "aida",
      "pas",
      "hook",
      "cta",
      "benefit",
      "objection",
      "proof",
      "testimonial",
      "urgency",
      "scarcity",
    ],
    chart: [
      "chart",
      "graph",
      "bar",
      "line",
      "pie",
      "funnel",
      "metrics",
      "data",
      "visualization",
      "kpi",
      "trend",
      "comparison",
      "heatmap",
      "gauge",
    ],
  };

  const scores: Record<string, number> = {};
  for (const [domain, keywords] of Object.entries(domainKeywords)) {
    scores[domain] = keywords.filter((kw) => queryLower.includes(kw)).length;
  }

  let best = "strategy";
  let bestScore = 0;
  for (const [domain, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestScore = score;
      best = domain;
    }
  }
  return bestScore > 0 ? best : "strategy";
}

export interface SearchResult {
  domain: string;
  query: string;
  file: string;
  count: number;
  results: Record<string, string>[];
  error?: string;
}

export function search(
  query: string,
  domain?: string | null,
  maxResults: number = MAX_RESULTS,
): SearchResult {
  if (!domain) {
    domain = detectDomain(query);
  }

  const config = CSV_CONFIG[domain] || CSV_CONFIG["strategy"];
  const filepath = path.join(DATA_DIR, config.file);

  if (!fs.existsSync(filepath)) {
    return {
      error: `File not found: ${filepath}`,
      domain,
      query,
      file: config.file,
      count: 0,
      results: [],
    };
  }

  const results = searchCsv(filepath, config.search_cols, config.output_cols, query, maxResults);

  return {
    domain,
    query,
    file: config.file,
    count: results.length,
    results,
  };
}

export function searchAll(query: string, maxResults: number = 2): Record<string, SearchResult> {
  const allResults: Record<string, SearchResult> = {};

  for (const domain of AVAILABLE_DOMAINS) {
    const result = search(query, domain, maxResults);
    if (result.count > 0) {
      allResults[domain] = result;
    }
  }

  return allResults;
}

// ============ CONTEXTUAL SEARCH (Premium Slide System) ============

interface DecisionCsvConfig {
  file: string;
  key_col: string;
}

const DECISION_CSV_CONFIG: Record<string, DecisionCsvConfig> = {
  "layout-logic": {
    file: "slide-layout-logic.csv",
    key_col: "goal",
  },
  typography: {
    file: "slide-typography.csv",
    key_col: "content_type",
  },
  "color-logic": {
    file: "slide-color-logic.csv",
    key_col: "emotion",
  },
  backgrounds: {
    file: "slide-backgrounds.csv",
    key_col: "slide_type",
  },
};

function loadDecisionCsv(csvType: string): Record<string, Record<string, string>> {
  const config = DECISION_CSV_CONFIG[csvType];
  if (!config) return {};

  const filepath = path.join(DATA_DIR, config.file);
  if (!fs.existsSync(filepath)) return {};

  const data = loadCsv(filepath);
  const result: Record<string, Record<string, string>> = {};
  for (const row of data) {
    if (config.key_col in row) {
      result[row[config.key_col]] = row;
    }
  }
  return result;
}

export function getLayoutForGoal(
  goal: string,
  previousEmotion?: string | null,
): Record<string, string> & { _pattern_break?: boolean; _contrast_with?: string } {
  const layouts = loadDecisionCsv("layout-logic");
  const row = layouts[goal] || layouts["features"] || {};

  const result: Record<string, string> & {
    _pattern_break?: boolean;
    _contrast_with?: string;
  } = { ...row };

  // Apply pattern-breaking logic
  if (result.break_pattern === "true" && previousEmotion) {
    result._pattern_break = true;
    result._contrast_with = previousEmotion;
  }

  return result;
}

export function getTypographyForSlide(
  slideType: string,
  hasMetrics = false,
  hasQuote = false,
): Record<string, string> {
  const typography = loadDecisionCsv("typography");

  if (hasMetrics) return typography["metric-callout"] || {};
  if (hasQuote) return typography["quote-block"] || {};

  const typeMap: Record<string, string> = {
    hero: "hero-statement",
    hook: "hero-statement",
    title: "title-only",
    problem: "subtitle-heavy",
    agitation: "metric-callout",
    solution: "subtitle-heavy",
    features: "feature-grid",
    proof: "metric-callout",
    traction: "data-insight",
    social: "quote-block",
    testimonial: "testimonial",
    pricing: "pricing",
    team: "team",
    cta: "cta-action",
    comparison: "comparison",
    timeline: "timeline",
  };

  const contentType = typeMap[slideType] || "feature-grid";
  return typography[contentType] || {};
}

export function getColorForEmotion(emotion: string): Record<string, string> {
  const colors = loadDecisionCsv("color-logic");
  return colors[emotion] || colors["clarity"] || {};
}

export function getBackgroundConfig(slideType: string): Record<string, string> {
  const backgrounds = loadDecisionCsv("backgrounds");
  return backgrounds[slideType] || {};
}

export function shouldUseFullBleed(
  slideIndex: number,
  totalSlides: number,
  emotion: string,
): boolean {
  const highEmotionBeats = ["hope", "urgency", "fear", "curiosity"];

  if (!highEmotionBeats.includes(emotion)) return false;
  if (totalSlides < 3) return false;

  const third = Math.floor(totalSlides / 3);
  const strategicPositions = [1, third, third * 2, totalSlides - 1];

  return strategicPositions.includes(slideIndex);
}

export function calculatePatternBreak(
  slideIndex: number,
  totalSlides: number,
  previousEmotion?: string | null,
): boolean {
  if (totalSlides < 5) return false;

  const third = Math.floor(totalSlides / 3);
  if (slideIndex === third || slideIndex === third * 2) return true;

  const contrastingEmotions: Record<string, string[]> = {
    frustration: ["hope", "relief"],
    hope: ["frustration", "fear"],
    fear: ["hope", "relief"],
  };

  if (previousEmotion && previousEmotion in contrastingEmotions) return true;

  return false;
}

export interface ContextResult {
  query: string;
  context: Record<string, any>;
  base_results: Record<string, SearchResult>;
}

export function searchWithContext(
  query: string,
  slidePosition = 1,
  totalSlides = 9,
  previousEmotion?: string | null,
): ContextResult {
  // Get base results from existing BM25 search
  const baseResults = searchAll(query, 2);

  // Detect likely slide goal from query
  let goal = detectDomain(query.toLowerCase());
  if (query.toLowerCase().includes("problem")) goal = "problem";
  else if (query.toLowerCase().includes("solution")) goal = "solution";
  else if (query.toLowerCase().includes("cta") || query.toLowerCase().includes("call to action"))
    goal = "cta";
  else if (query.toLowerCase().includes("hook") || query.toLowerCase().includes("title"))
    goal = "hook";
  else if (query.toLowerCase().includes("traction") || query.toLowerCase().includes("metric"))
    goal = "traction";

  // Enrich with contextual recommendations
  const context: Record<string, any> = {
    slide_position: slidePosition,
    total_slides: totalSlides,
    previous_emotion: previousEmotion,
    inferred_goal: goal,
  };

  // Get layout recommendation
  const layout = getLayoutForGoal(goal, previousEmotion);
  if (layout && Object.keys(layout).length > 0) {
    context.recommended_layout = layout.layout_pattern;
    context.layout_direction = layout.direction;
    context.visual_weight = layout.visual_weight;
    context.use_background_image = layout.use_bg_image === "true";
  }

  // Get typography recommendation
  const typography = getTypographyForSlide(goal);
  if (typography && Object.keys(typography).length > 0) {
    context.typography = {
      primary_size: typography.primary_size,
      secondary_size: typography.secondary_size,
      weight_contrast: typography.weight_contrast,
    };
  }

  // Get color treatment
  const emotion = layout?.emotion || "clarity";
  const color = getColorForEmotion(emotion);
  if (color && Object.keys(color).length > 0) {
    context.color_treatment = {
      background: color.background,
      text_color: color.text_color,
      accent_usage: color.accent_usage,
      card_style: color.card_style,
    };
  }

  // Calculate pattern breaking
  context.should_break_pattern = calculatePatternBreak(slidePosition, totalSlides, previousEmotion);
  context.should_use_full_bleed = shouldUseFullBleed(slidePosition, totalSlides, emotion);

  // Get background config if needed
  if (context.use_background_image) {
    const bgConfig = getBackgroundConfig(goal);
    if (bgConfig && Object.keys(bgConfig).length > 0) {
      context.background = {
        image_category: bgConfig.image_category,
        overlay_style: bgConfig.overlay_style,
        search_keywords: bgConfig.search_keywords,
      };
    }
  }

  // Suggested animation classes
  const animationMap: Record<string, string> = {
    hook: "animate-fade-up",
    problem: "animate-fade-up",
    agitation: "animate-count animate-stagger",
    solution: "animate-scale",
    features: "animate-stagger",
    traction: "animate-chart animate-count",
    proof: "animate-stagger-scale",
    social: "animate-fade-up",
    cta: "animate-pulse",
  };
  context.animation_class = animationMap[goal] || "animate-fade-up";

  return {
    query,
    context,
    base_results: baseResults,
  };
}
