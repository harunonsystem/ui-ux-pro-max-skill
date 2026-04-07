#!/usr/bin/env npx tsx
/**
 * Logo Design Core - BM25 search engine for logo design guidelines
 */

import * as fs from "fs";
import * as path from "path";

// ============ CONFIGURATION ============
const DATA_DIR = path.resolve(__dirname, "..", "..", "data", "logo");
export const MAX_RESULTS = 3;

interface CsvDomainConfig {
  file: string;
  search_cols: string[];
  output_cols: string[];
}

export const CSV_CONFIG: Record<string, CsvDomainConfig> = {
  style: {
    file: "styles.csv",
    search_cols: ["Style Name", "Category", "Keywords", "Best For"],
    output_cols: [
      "Style Name",
      "Category",
      "Keywords",
      "Primary Colors",
      "Secondary Colors",
      "Typography",
      "Effects",
      "Best For",
      "Avoid For",
      "Complexity",
      "Era",
    ],
  },
  color: {
    file: "colors.csv",
    search_cols: ["Palette Name", "Category", "Keywords", "Psychology", "Best For"],
    output_cols: [
      "Palette Name",
      "Category",
      "Keywords",
      "Primary Hex",
      "Secondary Hex",
      "Accent Hex",
      "Background Hex",
      "Text Hex",
      "Psychology",
      "Best For",
      "Avoid For",
    ],
  },
  industry: {
    file: "industries.csv",
    search_cols: ["Industry", "Keywords", "Recommended Styles", "Mood"],
    output_cols: [
      "Industry",
      "Keywords",
      "Recommended Styles",
      "Primary Colors",
      "Typography",
      "Common Symbols",
      "Mood",
      "Best Practices",
      "Avoid",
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
          fields.push(current);
          current = "";
        } else {
          current += ch;
        }
      }
    }
    fields.push(current);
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

    for (const doc of this.corpus) {
      const seen = new Set<string>();
      for (const word of doc) {
        if (!seen.has(word)) {
          this.docFreqs[word] = (this.docFreqs[word] || 0) + 1;
          seen.add(word);
        }
      }
    }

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
        termFreqs[word] = (termFreqs[word] || 0) + 1;
      }

      let docScore = 0;
      for (const token of queryTokens) {
        if (token in this.idf) {
          const tf = termFreqs[token] || 0;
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
      const filtered: Record<string, string> = {};
      for (const col of outputCols) {
        if (col in row) {
          filtered[col] = row[col];
        }
      }
      results.push(filtered);
    }
  }

  return results;
}

export function detectDomain(query: string): string {
  const queryLower = query.toLowerCase();

  const domainKeywords: Record<string, string[]> = {
    style: [
      "style",
      "minimalist",
      "vintage",
      "modern",
      "retro",
      "geometric",
      "abstract",
      "emblem",
      "badge",
      "wordmark",
      "mascot",
      "luxury",
      "playful",
      "corporate",
    ],
    color: [
      "color",
      "palette",
      "hex",
      "#",
      "rgb",
      "blue",
      "red",
      "green",
      "gold",
      "warm",
      "cool",
      "vibrant",
      "pastel",
    ],
    industry: [
      "tech",
      "healthcare",
      "finance",
      "legal",
      "restaurant",
      "food",
      "fashion",
      "beauty",
      "education",
      "sports",
      "fitness",
      "real estate",
      "crypto",
      "gaming",
    ],
  };

  const scores: Record<string, number> = {};
  for (const [domain, keywords] of Object.entries(domainKeywords)) {
    scores[domain] = keywords.filter((kw) => queryLower.includes(kw)).length;
  }

  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : "style";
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

  const config = CSV_CONFIG[domain] ?? CSV_CONFIG["style"];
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
