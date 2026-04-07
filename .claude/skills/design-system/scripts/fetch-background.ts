#!/usr/bin/env npx tsx
/**
 * Background Image Fetcher
 * Fetches real images from Pexels for slide backgrounds.
 * Uses curated images (no API key required).
 */

import * as fs from "fs";
import * as path from "path";

// Project root relative to this script
const PROJECT_ROOT = path.resolve(__dirname, "..", "..", "..", "..", "..");
const TOKENS_PATH = path.join(PROJECT_ROOT, "assets", "design-tokens.json");
const BACKGROUNDS_CSV = path.join(__dirname, "..", "data", "slide-backgrounds.csv");

// ============ SIMPLE CSV PARSER ============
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

function parseCsv(content: string): Record<string, string>[] {
  const lines = content.split("\n");
  if (lines.length < 2) return [];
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

// ============ TOKEN RESOLUTION ============
interface BrandColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
}

function resolveTokenReference(ref: string, tokens: any): string | null {
  if (!ref || !ref.startsWith("{") || !ref.endsWith("}")) {
    return ref; // Already a value, not a reference
  }

  const pathParts = ref.slice(1, -1).split(".");
  let current: any = tokens;
  for (const key of pathParts) {
    if (current && typeof current === "object") {
      current = current[key];
    } else {
      return null;
    }
  }
  if (current && typeof current === "object" && "$value" in current) {
    return current["$value"];
  }
  return current as string;
}

export function loadBrandColors(): BrandColors {
  try {
    const content = fs.readFileSync(TOKENS_PATH, "utf-8");
    const tokens = JSON.parse(content);

    const colors = tokens?.primitive?.color || {};
    const semantic = tokens?.semantic?.color || {};

    // Try semantic tokens first (preferred) - resolve references
    if (semantic && Object.keys(semantic).length > 0) {
      const primaryRef = semantic?.primary?.$value;
      const secondaryRef = semantic?.secondary?.$value;
      const accentRef = semantic?.accent?.$value;
      const backgroundRef = semantic?.background?.$value;

      const primary = resolveTokenReference(primaryRef, tokens);
      const secondary = resolveTokenReference(secondaryRef, tokens);
      const accent = resolveTokenReference(accentRef, tokens);
      const background = resolveTokenReference(backgroundRef, tokens);

      if (primary && secondary) {
        return {
          primary,
          secondary,
          accent: accent || primary,
          background: background || "#0D0D0D",
        };
      }
    }

    // Fallback: find first color palette with 500 value (primary)
    const primaryKeys = ["ocean-blue", "coral", "blue", "primary"];
    const secondaryKeys = ["golden-amber", "purple", "amber", "secondary"];
    const accentKeys = ["emerald", "mint", "green", "accent"];

    let primaryColor: string | null = null;
    let secondaryColor: string | null = null;
    let accentColor: string | null = null;

    for (const key of primaryKeys) {
      if (key in colors && typeof colors[key] === "object") {
        primaryColor = colors[key]?.["500"]?.$value;
        if (primaryColor) break;
      }
    }

    for (const key of secondaryKeys) {
      if (key in colors && typeof colors[key] === "object") {
        secondaryColor = colors[key]?.["500"]?.$value;
        if (secondaryColor) break;
      }
    }

    for (const key of accentKeys) {
      if (key in colors && typeof colors[key] === "object") {
        accentColor = colors[key]?.["500"]?.$value;
        if (accentColor) break;
      }
    }

    const bg = colors?.dark?.["800"]?.$value || "#0D0D0D";

    return {
      primary: primaryColor || "#3B82F6",
      secondary: secondaryColor || "#F59E0B",
      accent: accentColor || "#10B981",
      background: bg,
    };
  } catch {
    // Fallback defaults
    return {
      primary: "#3B82F6",
      secondary: "#F59E0B",
      accent: "#10B981",
      background: "#0D0D0D",
    };
  }
}

export function loadBackgroundsConfig(): Record<string, Record<string, string>> {
  const config: Record<string, Record<string, string>> = {};
  try {
    const content = fs.readFileSync(BACKGROUNDS_CSV, "utf-8");
    const rows = parseCsv(content);
    for (const row of rows) {
      config[row["slide_type"]] = row;
    }
  } catch {
    console.log(`Warning: ${BACKGROUNDS_CSV} not found`);
  }
  return config;
}

export function getOverlayCss(style: string, brandColors: BrandColors): string {
  const overlays: Record<string, string> = {
    "gradient-dark": `linear-gradient(135deg, ${brandColors.background}E6, ${brandColors.background}B3)`,
    "gradient-brand": `linear-gradient(135deg, ${brandColors.primary}CC, ${brandColors.secondary}99)`,
    "gradient-accent": `linear-gradient(135deg, ${brandColors.accent}99, transparent)`,
    "blur-dark": `rgba(13,13,13,0.8)`,
    "desaturate-dark": `rgba(13,13,13,0.7)`,
  };
  return overlays[style] || overlays["gradient-dark"];
}

// Curated high-quality images from Pexels (free to use, pre-selected for brand aesthetic)
const CURATED_IMAGES: Record<string, string[]> = {
  hero: [
    "https://images.pexels.com/photos/3861969/pexels-photo-3861969.jpeg?auto=compress&cs=tinysrgb&w=1920",
    "https://images.pexels.com/photos/2582937/pexels-photo-2582937.jpeg?auto=compress&cs=tinysrgb&w=1920",
    "https://images.pexels.com/photos/1089438/pexels-photo-1089438.jpeg?auto=compress&cs=tinysrgb&w=1920",
  ],
  vision: [
    "https://images.pexels.com/photos/3183150/pexels-photo-3183150.jpeg?auto=compress&cs=tinysrgb&w=1920",
    "https://images.pexels.com/photos/3182812/pexels-photo-3182812.jpeg?auto=compress&cs=tinysrgb&w=1920",
    "https://images.pexels.com/photos/3184291/pexels-photo-3184291.jpeg?auto=compress&cs=tinysrgb&w=1920",
  ],
  team: [
    "https://images.pexels.com/photos/3184418/pexels-photo-3184418.jpeg?auto=compress&cs=tinysrgb&w=1920",
    "https://images.pexels.com/photos/3184338/pexels-photo-3184338.jpeg?auto=compress&cs=tinysrgb&w=1920",
    "https://images.pexels.com/photos/3182773/pexels-photo-3182773.jpeg?auto=compress&cs=tinysrgb&w=1920",
  ],
  testimonial: [
    "https://images.pexels.com/photos/3184465/pexels-photo-3184465.jpeg?auto=compress&cs=tinysrgb&w=1920",
    "https://images.pexels.com/photos/1181622/pexels-photo-1181622.jpeg?auto=compress&cs=tinysrgb&w=1920",
  ],
  cta: [
    "https://images.pexels.com/photos/3184339/pexels-photo-3184339.jpeg?auto=compress&cs=tinysrgb&w=1920",
    "https://images.pexels.com/photos/3184298/pexels-photo-3184298.jpeg?auto=compress&cs=tinysrgb&w=1920",
  ],
  problem: [
    "https://images.pexels.com/photos/3760529/pexels-photo-3760529.jpeg?auto=compress&cs=tinysrgb&w=1920",
    "https://images.pexels.com/photos/897817/pexels-photo-897817.jpeg?auto=compress&cs=tinysrgb&w=1920",
  ],
  solution: [
    "https://images.pexels.com/photos/3184292/pexels-photo-3184292.jpeg?auto=compress&cs=tinysrgb&w=1920",
    "https://images.pexels.com/photos/3184644/pexels-photo-3184644.jpeg?auto=compress&cs=tinysrgb&w=1920",
  ],
  hook: [
    "https://images.pexels.com/photos/2582937/pexels-photo-2582937.jpeg?auto=compress&cs=tinysrgb&w=1920",
    "https://images.pexels.com/photos/1089438/pexels-photo-1089438.jpeg?auto=compress&cs=tinysrgb&w=1920",
  ],
  social: [
    "https://images.pexels.com/photos/3184360/pexels-photo-3184360.jpeg?auto=compress&cs=tinysrgb&w=1920",
    "https://images.pexels.com/photos/3184287/pexels-photo-3184287.jpeg?auto=compress&cs=tinysrgb&w=1920",
  ],
  demo: [
    "https://images.pexels.com/photos/1181675/pexels-photo-1181675.jpeg?auto=compress&cs=tinysrgb&w=1920",
    "https://images.pexels.com/photos/3861958/pexels-photo-3861958.jpeg?auto=compress&cs=tinysrgb&w=1920",
  ],
};

export function getCuratedImages(slideType: string): string[] {
  return CURATED_IMAGES[slideType] || CURATED_IMAGES["hero"] || [];
}

export function getPexelsSearchUrl(keywords: string): string {
  return `https://www.pexels.com/search/${encodeURIComponent(keywords)}/`;
}

export interface BackgroundImageResult {
  url: string | null;
  all_urls?: string[];
  overlay: string;
  attribution?: string;
  source?: string;
  search_url: string;
  keywords?: string;
  available_types?: string[];
}

export function getBackgroundImage(slideType: string): BackgroundImageResult {
  const brandColors = loadBrandColors();
  const config = loadBackgroundsConfig();

  const slideConfig = config[slideType];
  let overlayStyle = "gradient-dark";
  let keywords = slideType;

  if (slideConfig) {
    keywords = slideConfig["search_keywords"] || slideConfig["image_category"] || slideType;
    overlayStyle = slideConfig["overlay_style"] || "gradient-dark";
  }

  // Get curated images
  const urls = getCuratedImages(slideType);
  if (urls.length > 0) {
    return {
      url: urls[0],
      all_urls: urls,
      overlay: getOverlayCss(overlayStyle, brandColors),
      attribution: "Photo from Pexels (free to use)",
      source: "pexels-curated",
      search_url: getPexelsSearchUrl(keywords),
    };
  }

  // Fallback: provide search URL for manual selection
  return {
    url: null,
    overlay: getOverlayCss(overlayStyle, brandColors),
    keywords,
    search_url: getPexelsSearchUrl(keywords),
    available_types: Object.keys(CURATED_IMAGES),
  };
}

export function generateCssForBackground(
  result: BackgroundImageResult,
  slideClass = ".slide-with-bg",
): string {
  if (!result.url) {
    const searchUrl = result.search_url || "";
    return `/* No image scraped. Search manually: ${searchUrl} */
/* Overlay ready: ${result.overlay || "gradient-dark"} */
`;
  }

  return `${slideClass} {
    background-image: url('${result.url}');
    background-size: cover;
    background-position: center;
    position: relative;
}

${slideClass}::before {
    content: '';
    position: absolute;
    inset: 0;
    background: ${result.overlay};
}

${slideClass} .content {
    position: relative;
    z-index: 1;
}

/* ${result.attribution || "Pexels"} - ${result.search_url || ""} */
`;
}

// ============ CLI ============
function main(): void {
  const args = process.argv.slice(2);

  const hasFlag = (flag: string): boolean => args.includes(flag);
  const positional = args.filter((a) => !a.startsWith("--"));

  if (hasFlag("--colors")) {
    const colors = loadBrandColors();
    console.log("\nBrand Colors (from design-tokens.json):");
    for (const [name, value] of Object.entries(colors)) {
      console.log(`  ${name}: ${value}`);
    }
    return;
  }

  if (hasFlag("--list")) {
    console.log("\nAvailable slide types (curated images):");
    for (const [slideType, urls] of Object.entries(CURATED_IMAGES)) {
      console.log(`  ${slideType}: ${urls.length} images`);
    }
    return;
  }

  const slideType = positional[0];
  if (!slideType) {
    console.log(
      "Usage: fetch-background.ts <slide_type> [--list] [--css] [--json] [--colors] [--all]",
    );
    return;
  }

  const result = getBackgroundImage(slideType);

  if (hasFlag("--json")) {
    console.log(JSON.stringify(result, null, 2));
  } else if (hasFlag("--css")) {
    console.log(generateCssForBackground(result));
  } else if (hasFlag("--all")) {
    console.log(`\nAll images for '${slideType}':`);
    const allUrls = result.all_urls || [];
    allUrls.forEach((url, i) => {
      console.log(`  ${i + 1}. ${url}`);
    });
  } else {
    console.log(`\nImage URL: ${result.url}`);
    console.log(`Alternatives: ${(result.all_urls || []).length} available (use --all)`);
    console.log(`Overlay: ${result.overlay}`);
  }
}

main();
