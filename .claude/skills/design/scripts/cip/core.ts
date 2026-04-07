#!/usr/bin/env npx tsx
/**
 * CIP Design Core - BM25 search engine for Corporate Identity Program design guidelines
 */

import * as fs from "fs";
import * as path from "path";

// ============ CONFIGURATION ============
const DATA_DIR = path.resolve(__dirname, "..", "..", "data", "cip");
const MAX_RESULTS = 3;

interface CsvColumnConfig {
  file: string;
  search_cols: string[];
  output_cols: string[];
}

export const CSV_CONFIG: Record<string, CsvColumnConfig> = {
  deliverable: {
    file: "deliverables.csv",
    search_cols: ["Deliverable", "Category", "Keywords", "Description", "Mockup Context"],
    output_cols: [
      "Deliverable",
      "Category",
      "Keywords",
      "Description",
      "Dimensions",
      "File Format",
      "Logo Placement",
      "Color Usage",
      "Typography Notes",
      "Mockup Context",
      "Best Practices",
      "Avoid",
    ],
  },
  style: {
    file: "styles.csv",
    search_cols: ["Style Name", "Category", "Keywords", "Description", "Mood"],
    output_cols: [
      "Style Name",
      "Category",
      "Keywords",
      "Description",
      "Primary Colors",
      "Secondary Colors",
      "Typography",
      "Materials",
      "Finishes",
      "Mood",
      "Best For",
      "Avoid For",
    ],
  },
  industry: {
    file: "industries.csv",
    search_cols: ["Industry", "Keywords", "CIP Style", "Mood"],
    output_cols: [
      "Industry",
      "Keywords",
      "CIP Style",
      "Primary Colors",
      "Secondary Colors",
      "Typography",
      "Key Deliverables",
      "Mood",
      "Best Practices",
      "Avoid",
    ],
  },
  mockup: {
    file: "mockup-contexts.csv",
    search_cols: ["Context Name", "Category", "Keywords", "Scene Description"],
    output_cols: [
      "Context Name",
      "Category",
      "Keywords",
      "Scene Description",
      "Lighting",
      "Environment",
      "Props",
      "Camera Angle",
      "Background",
      "Style Notes",
      "Best For",
      "Prompt Modifiers",
    ],
  },
};

// ============ SIMPLE CSV PARSER ============
function parseCsv(content: string): Record<string, string>[] {
  const lines = content.split("\n");
  if (lines.length === 0) return [];

  const parseRow = (line: string): string[] => {
    const fields: string[] = [];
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
          fields.push(current.trim());
          current = "";
        } else {
          current += ch;
        }
      }
    }
    fields.push(current.trim());
    return fields;
  };

  const headers = parseRow(lines[0]);
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const values = parseRow(line);
    const row: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = values[j] ?? "";
    }
    rows.push(row);
  }
  return rows;
}

// ============ BM25 IMPLEMENTATION ============
class BM25 {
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

  tokenize(text: string): string[] {
    const cleaned = String(text)
      .toLowerCase()
      .replace(/[^\w\s]/g, " ");
    return cleaned.split(/\s+/).filter((w) => w.length > 2);
  }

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
          this.docFreqs[word] = (this.docFreqs[word] ?? 0) + 1;
          seen.add(word);
        }
      }
    }

    this.idf = {};
    for (const [word, freq] of Object.entries(this.docFreqs)) {
      this.idf[word] = Math.log((this.N - freq + 0.5) / (freq + 0.5) + 1);
    }
  }

  score(query: string): [number, number][] {
    const queryTokens = this.tokenize(query);
    const scores: [number, number][] = [];

    for (let idx = 0; idx < this.corpus.length; idx++) {
      const doc = this.corpus[idx];
      const docLen = this.docLengths[idx];
      const termFreqs: Record<string, number> = {};
      for (const word of doc) {
        termFreqs[word] = (termFreqs[word] ?? 0) + 1;
      }

      let docScore = 0;
      for (const token of queryTokens) {
        if (token in this.idf) {
          const tf = termFreqs[token] ?? 0;
          const idfVal = this.idf[token];
          const numerator = tf * (this.k1 + 1);
          const denominator = tf + this.k1 * (1 - this.b + (this.b * docLen) / this.avgdl);
          docScore += idfVal * (numerator / denominator);
        }
      }

      scores.push([idx, docScore]);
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
  const documents = data.map((row) => searchCols.map((col) => row[col] ?? "").join(" "));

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
        if (col in row) {
          result[col] = row[col];
        }
      }
      results.push(result);
    }
  }

  return results;
}

export interface SearchResult {
  domain: string;
  query: string;
  file: string;
  count: number;
  results: Record<string, string>[];
  error?: string;
}

export function detectDomain(query: string): string {
  const queryLower = query.toLowerCase();

  const domainKeywords: Record<string, string[]> = {
    deliverable: [
      "card",
      "letterhead",
      "envelope",
      "folder",
      "shirt",
      "cap",
      "badge",
      "signage",
      "vehicle",
      "car",
      "van",
      "stationery",
      "uniform",
      "merchandise",
      "packaging",
      "banner",
      "booth",
    ],
    style: [
      "style",
      "minimal",
      "modern",
      "luxury",
      "vintage",
      "industrial",
      "elegant",
      "bold",
      "corporate",
      "organic",
      "playful",
    ],
    industry: [
      "tech",
      "finance",
      "legal",
      "healthcare",
      "hospitality",
      "food",
      "fashion",
      "retail",
      "construction",
      "logistics",
    ],
    mockup: [
      "mockup",
      "scene",
      "context",
      "photo",
      "shot",
      "lighting",
      "background",
      "studio",
      "lifestyle",
    ],
  };

  const scores: Record<string, number> = {};
  for (const [domain, keywords] of Object.entries(domainKeywords)) {
    scores[domain] = keywords.filter((kw) => queryLower.includes(kw)).length;
  }

  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : "deliverable";
}

export function search(
  query: string,
  domain?: string | null,
  maxResults: number = MAX_RESULTS,
): SearchResult {
  if (!domain) {
    domain = detectDomain(query);
  }

  const config = CSV_CONFIG[domain] ?? CSV_CONFIG["deliverable"];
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

export function searchAll(
  query: string,
  maxResults: number = 2,
): Record<string, Record<string, string>[]> {
  const allResults: Record<string, Record<string, string>[]> = {};
  for (const domain of Object.keys(CSV_CONFIG)) {
    const result = search(query, domain, maxResults);
    if (result.results && result.results.length > 0) {
      allResults[domain] = result.results;
    }
  }
  return allResults;
}

export interface CipBrief {
  brand_name: string;
  industry: Record<string, string>;
  style: Record<string, string>;
  recommended_deliverables: Record<string, string>[];
  color_system: {
    primary: string;
    secondary: string;
  };
  typography: string;
  materials: string;
  finishes: string;
}

export function getCipBrief(
  brandName: string,
  industryQuery: string,
  styleQuery?: string | null,
): CipBrief {
  // Search industry
  const industryResults = search(industryQuery, "industry", 1);
  const industry = industryResults.results?.[0] ?? {};

  // Search style (use industry style if not specified)
  const effectiveStyleQuery = styleQuery || industry["CIP Style"] || "corporate minimal";
  const styleResults = search(effectiveStyleQuery, "style", 1);
  const style = styleResults.results?.[0] ?? {};

  // Get recommended deliverables for the industry
  const keyDeliverables = (industry["Key Deliverables"] ?? "").split(/\s+/);
  const deliverableResults: Record<string, string>[] = [];
  for (const d of keyDeliverables.slice(0, 5)) {
    if (!d) continue;
    const result = search(d, "deliverable", 1);
    if (result.results && result.results.length > 0) {
      deliverableResults.push(result.results[0]);
    }
  }

  return {
    brand_name: brandName,
    industry,
    style,
    recommended_deliverables: deliverableResults,
    color_system: {
      primary: style["Primary Colors"] || industry["Primary Colors"] || "",
      secondary: style["Secondary Colors"] || industry["Secondary Colors"] || "",
    },
    typography: style["Typography"] || industry["Typography"] || "",
    materials: style["Materials"] || "",
    finishes: style["Finishes"] || "",
  };
}
