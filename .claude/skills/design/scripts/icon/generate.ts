#!/usr/bin/env npx tsx
/**
 * Icon Generation Script using Gemini 3.1 Pro Preview API
 * Generates SVG icons via text generation (SVG is XML text format)
 *
 * Model: gemini-3.1-pro-preview - best thinking, token efficiency, factual consistency
 *
 * Usage:
 *   npx tsx generate.ts --prompt "settings gear icon" --style outlined
 *   npx tsx generate.ts --prompt "shopping cart" --style filled --color "#6366F1"
 *   npx tsx generate.ts --name "dashboard" --category navigation --style duotone
 *   npx tsx generate.ts --prompt "cloud upload" --batch 4 --output-dir ./icons
 *   npx tsx generate.ts --prompt "user profile" --sizes "16,24,32,48"
 */

import * as fs from "fs";
import * as path from "path";

// Load environment variables
function loadEnv(): void {
  const envPaths = [
    path.resolve(__dirname, "..", "..", ".env"),
    path.join(process.env.HOME || process.env.USERPROFILE || "", ".claude", "skills", ".env"),
    path.join(process.env.HOME || process.env.USERPROFILE || "", ".claude", ".env"),
  ];

  for (const envPath of envPaths) {
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf-8");
      for (const rawLine of content.split("\n")) {
        const line = rawLine.trim();
        if (line && !line.startsWith("#") && line.includes("=")) {
          const eqIdx = line.indexOf("=");
          const key = line.slice(0, eqIdx);
          let value = line.slice(eqIdx + 1);
          value = value.replace(/^["']|["']$/g, "");
          if (!(key in process.env)) {
            process.env[key] = value;
          }
        }
      }
    }
  }
}

loadEnv();

// Dynamic import for @google/generative-ai
let GoogleGenerativeAI: any;

async function loadGemini(): Promise<void> {
  try {
    const mod = await import("@google/generative-ai");
    GoogleGenerativeAI = mod.GoogleGenerativeAI;
  } catch {
    console.error("Error: @google/generative-ai package not installed.");
    console.error("Install with: npm install @google/generative-ai");
    process.exit(1);
  }
}

// ============ CONFIGURATION ============
const MODEL = "gemini-3.1-pro-preview";

// Icon styles with SVG-specific instructions
const ICON_STYLES: Record<string, string> = {
  outlined: "outlined stroke icons, 2px stroke width, no fill, clean open paths",
  filled: "solid filled icons, no stroke, flat color fills, bold shapes",
  duotone:
    "duotone style with primary color at full opacity and secondary color at 30% opacity, layered shapes",
  thin: "thin line icons, 1px or 1.5px stroke width, delicate minimalist lines",
  bold: "bold thick line icons, 3px stroke width, heavy weight, impactful",
  rounded: "rounded icons with round line caps and joins, soft corners, friendly feel",
  sharp: "sharp angular icons, square line caps and mitered joins, precise edges",
  flat: "flat design icons, solid fills, no gradients or shadows, geometric simplicity",
  gradient: "linear or radial gradient fills, modern vibrant color transitions",
  glassmorphism:
    "glassmorphism style with semi-transparent fills, blur backdrop effect simulation, frosted glass",
  pixel: "pixel art style icons on a grid, retro 8-bit aesthetic, crisp edges",
  "hand-drawn":
    "hand-drawn sketch style, slightly irregular strokes, organic feel, imperfect lines",
  isometric: "isometric 3D projection, 30-degree angles, dimensional depth",
  glyph: "simple glyph style, single solid shape, minimal detail, pictogram",
  "animated-ready": "animated-ready SVG with named groups and IDs for CSS/JS animation targets",
};

const ICON_CATEGORIES: Record<string, string> = {
  navigation: "arrows, menus, hamburger, chevrons, home, back, forward, breadcrumb",
  action: "edit, delete, save, download, upload, share, copy, paste, print, search",
  communication: "email, chat, phone, video call, notification, bell, message bubble",
  media: "play, pause, stop, skip, volume, microphone, camera, image, gallery",
  file: "document, folder, archive, attachment, cloud, database, storage",
  user: "person, group, avatar, profile, settings, lock, key, shield",
  commerce: "cart, bag, wallet, credit card, receipt, tag, gift, store",
  data: "chart, graph, analytics, dashboard, table, filter, sort, calendar",
  development: "code, terminal, bug, git, API, server, database, deploy",
  social: "heart, star, thumbs up, bookmark, flag, trophy, badge, crown",
  weather: "sun, moon, cloud, rain, snow, wind, thunder, temperature",
  map: "pin, location, compass, globe, route, directions, map marker",
};

// SVG generation prompt template
const SVG_PROMPT_TEMPLATE = `Generate a clean, production-ready SVG icon.

Requirements:
- Output ONLY valid SVG code, nothing else
- ViewBox: "0 0 {viewbox} {viewbox}"
- Use currentColor for strokes/fills (inherits CSS color)
- No embedded fonts or text elements unless specifically requested
- No raster images or external references
- Optimized paths with minimal nodes
- Accessible: include <title> element with icon description
{style_instructions}
{color_instructions}
{size_instructions}

Icon to generate: {prompt}

Output the SVG code only, wrapped in \`\`\`svg\`\`\` code block.`;

const SVG_BATCH_PROMPT_TEMPLATE = `Generate {count} distinct SVG icon variations for: {prompt}

Requirements for EACH icon:
- Output ONLY valid SVG code
- ViewBox: "0 0 {viewbox} {viewbox}"
- Use currentColor for strokes/fills (inherits CSS color)
- No embedded fonts, raster images, or external references
- Optimized paths with minimal nodes
- Include <title> element with icon description
{style_instructions}
{color_instructions}

Generate {count} different visual interpretations. Output each SVG in a separate \`\`\`svg\`\`\` code block.
Label each variation (e.g., "Variation 1: [brief description]").`;

function extractSvgs(text: string): string[] {
  const svgs: string[] = [];

  // Try ```svg code blocks first
  const svgPattern = /```svg\s*\n(.*?)```/gs;
  let matches = [...text.matchAll(svgPattern)];
  if (matches.length > 0) {
    svgs.push(...matches.map((m) => m[1]));
  }

  // Fallback: try ```xml code blocks
  if (svgs.length === 0) {
    const xmlPattern = /```xml\s*\n(.*?)```/gs;
    matches = [...text.matchAll(xmlPattern)];
    svgs.push(...matches.map((m) => m[1]));
  }

  // Fallback: try bare <svg> tags
  if (svgs.length === 0) {
    const barePattern = /(<svg[^>]*>.*?<\/svg>)/gs;
    matches = [...text.matchAll(barePattern)];
    svgs.push(...matches.map((m) => m[1]));
  }

  // Clean up extracted SVGs
  const cleaned: string[] = [];
  for (let svg of svgs) {
    svg = svg.trim();
    if (!svg.startsWith("<svg")) {
      const match = svg.match(/(<svg[^>]*>.*?<\/svg>)/s);
      if (match) {
        svg = match[1];
      } else {
        continue;
      }
    }
    cleaned.push(svg);
  }

  return cleaned;
}

function applyColor(svgCode: string, color?: string | null): string {
  if (!color) return svgCode;

  // Replace currentColor with the specified color
  let result = svgCode.replace(/currentColor/g, color);

  // If no currentColor was present, add fill/stroke color
  if (!result.includes(color)) {
    result = result.replace("<svg", `<svg color="${color}"`);
  }

  return result;
}

function applyViewboxSize(svgCode: string, size?: number | null): string {
  if (!size) return svgCode;

  // Update width/height attributes if present
  let result = svgCode.replace(/width="[^"]*"/, `width="${size}"`);
  result = result.replace(/height="[^"]*"/, `height="${size}"`);

  // Add width/height if not present
  if (!result.includes("width=")) {
    result = result.replace("<svg", `<svg width="${size}" height="${size}"`);
  }

  return result;
}

async function generateIcon(
  prompt: string,
  style?: string | null,
  category?: string | null,
  name?: string | null,
  color?: string | null,
  size: number = 24,
  outputPath?: string | null,
  viewbox: number = 24,
): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Error: GEMINI_API_KEY not set");
    console.error("Set it with: export GEMINI_API_KEY='your-key'");
    return null;
  }

  const genAI = new GoogleGenerativeAI(apiKey);

  // Build style instructions
  let styleInstructions = "";
  if (style && style in ICON_STYLES) {
    styleInstructions = `- Style: ${ICON_STYLES[style]}`;
  }

  // Build color instructions
  let colorInstructions = "- Use currentColor for all strokes and fills";
  if (color) {
    colorInstructions = `- Use color: ${color} for primary elements, currentColor for secondary`;
  }

  // Build size instructions
  const sizeInstructions = `- Design for ${size}px display size, optimize detail level accordingly`;

  // Build final prompt
  let iconPrompt = prompt;
  if (category && category in ICON_CATEGORIES) {
    iconPrompt = `${prompt} (category: ${ICON_CATEGORIES[category]})`;
  }
  if (name) {
    iconPrompt = `'${name}' icon: ${iconPrompt}`;
  }

  const fullPrompt = SVG_PROMPT_TEMPLATE.replace("{prompt}", iconPrompt)
    .replace(/{viewbox}/g, String(viewbox))
    .replace("{style_instructions}", styleInstructions)
    .replace("{color_instructions}", colorInstructions)
    .replace("{size_instructions}", sizeInstructions);

  console.log(`Generating icon with ${MODEL}...`);
  console.log(`Prompt: ${prompt}`);
  if (style) {
    console.log(`Style: ${style}`);
  }
  console.log();

  try {
    const model = genAI.getGenerativeModel({
      model: MODEL,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 4096,
      },
    });

    const response = await model.generateContent(fullPrompt);
    const result = response.response;

    // Extract SVG from response
    let responseText = "";
    try {
      responseText = result.text();
    } catch {
      const candidates = result.candidates;
      if (candidates?.[0]?.content?.parts) {
        for (const part of candidates[0].content.parts) {
          if (part.text) {
            responseText += part.text;
          }
        }
      }
    }

    const svgs = extractSvgs(responseText);

    if (svgs.length === 0) {
      console.log("No valid SVG generated. Model response:");
      console.log(responseText.slice(0, 500));
      return null;
    }

    let svgCode = svgs[0];

    // Apply color if specified
    svgCode = applyColor(svgCode, color);

    // Apply size
    svgCode = applyViewboxSize(svgCode, size);

    // Determine output path
    if (!outputPath) {
      const timestamp = new Date()
        .toISOString()
        .replace(/[-:T]/g, "")
        .slice(0, 15)
        .replace(/(\d{8})(\d{6})/, "$1_$2");
      let slug = name || (prompt ? prompt.split(/\s+/)[0] : "icon");
      slug = slug.toLowerCase().replace(/[^a-zA-Z0-9_-]/g, "_");
      const styleSuffix = style ? `_${style}` : "";
      outputPath = `${slug}${styleSuffix}_${timestamp}.svg`;
    }

    // Save SVG
    fs.writeFileSync(outputPath, svgCode, "utf-8");
    console.log(`Icon saved to: ${outputPath}`);
    return outputPath;
  } catch (e: any) {
    console.error(`Error generating icon: ${e.message || e}`);
    return null;
  }
}

async function generateBatch(
  prompt: string,
  count: number,
  outputDir: string,
  style?: string | null,
  color?: string | null,
  viewbox: number = 24,
  name?: string | null,
): Promise<string[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Error: GEMINI_API_KEY not set");
    return [];
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  fs.mkdirSync(outputDir, { recursive: true });

  // Build instructions
  let styleInstructions = "";
  if (style && style in ICON_STYLES) {
    styleInstructions = `- Style: ${ICON_STYLES[style]}`;
  }

  let colorInstructions = "- Use currentColor for all strokes and fills";
  if (color) {
    colorInstructions = `- Use color: ${color} for primary elements`;
  }

  const fullPrompt = SVG_BATCH_PROMPT_TEMPLATE.replace(/{prompt}/g, prompt)
    .replace(/{count}/g, String(count))
    .replace(/{viewbox}/g, String(viewbox))
    .replace("{style_instructions}", styleInstructions)
    .replace("{color_instructions}", colorInstructions);

  console.log(`\n${"=".repeat(60)}`);
  console.log("  BATCH ICON GENERATION");
  console.log(`  Model: ${MODEL}`);
  console.log(`  Prompt: ${prompt}`);
  console.log(`  Variants: ${count}`);
  console.log(`  Output: ${outputDir}`);
  console.log(`${"=".repeat(60)}\n`);

  try {
    const model = genAI.getGenerativeModel({
      model: MODEL,
      generationConfig: {
        temperature: 0.9,
        maxOutputTokens: 16384,
      },
    });

    const response = await model.generateContent(fullPrompt);
    const result = response.response;

    let responseText = "";
    try {
      responseText = result.text();
    } catch {
      const candidates = result.candidates;
      if (candidates?.[0]?.content?.parts) {
        for (const part of candidates[0].content.parts) {
          if (part.text) {
            responseText += part.text;
          }
        }
      }
    }

    const svgs = extractSvgs(responseText);

    if (svgs.length === 0) {
      console.log("No valid SVGs generated.");
      console.log(responseText.slice(0, 500));
      return [];
    }

    const results: string[] = [];
    const slug =
      name ||
      prompt
        .split(/\s+/)[0]
        .toLowerCase()
        .replace(/[^a-zA-Z0-9_-]/g, "_");
    const styleSuffix = style ? `_${style}` : "";

    const toProcess = svgs.slice(0, count);
    for (let i = 0; i < toProcess.length; i++) {
      let svgCode = toProcess[i];
      svgCode = applyColor(svgCode, color);

      const filename = `${slug}${styleSuffix}_${String(i + 1).padStart(2, "0")}.svg`;
      const filepath = path.join(outputDir, filename);

      fs.writeFileSync(filepath, svgCode, "utf-8");
      results.push(filepath);
      console.log(`  [${i + 1}/${toProcess.length}] Saved: ${filename}`);
    }

    console.log(`\n${"=".repeat(60)}`);
    console.log(`  BATCH COMPLETE: ${results.length}/${count} icons generated`);
    console.log(`${"=".repeat(60)}\n`);

    return results;
  } catch (e: any) {
    console.error(`Error generating icons: ${e.message || e}`);
    return [];
  }
}

async function generateSizes(
  prompt: string,
  sizes: number[],
  style?: string | null,
  color?: string | null,
  outputDir?: string | null,
  name?: string | null,
): Promise<string[]> {
  const dir = outputDir || ".";
  fs.mkdirSync(dir, { recursive: true });

  const results: string[] = [];
  const slug =
    name ||
    prompt
      .split(/\s+/)[0]
      .toLowerCase()
      .replace(/[^a-zA-Z0-9_-]/g, "_");
  const styleSuffix = style ? `_${style}` : "";

  for (const size of sizes) {
    console.log(`Generating ${size}px variant...`);
    const filename = `${slug}${styleSuffix}_${size}px.svg`;
    const filepath = path.join(dir, filename);

    const result = await generateIcon(prompt, style, null, null, color, size, filepath, size);

    if (result) {
      results.push(result);
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  return results;
}

// ============ CLI ============
interface CliArgs {
  prompt?: string;
  name?: string;
  style?: string;
  category?: string;
  color?: string;
  size: number;
  viewbox: number;
  output?: string;
  outputDir?: string;
  batch?: number;
  sizes?: string;
  listStyles: boolean;
  listCategories: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args = argv.slice(2);
  const result: CliArgs = {
    size: 24,
    viewbox: 24,
    listStyles: false,
    listCategories: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case "--prompt":
      case "-p":
        result.prompt = args[++i];
        break;
      case "--name":
      case "-n":
        result.name = args[++i];
        break;
      case "--style":
      case "-s":
        result.style = args[++i];
        break;
      case "--category":
      case "-c":
        result.category = args[++i];
        break;
      case "--color":
        result.color = args[++i];
        break;
      case "--size":
        result.size = parseInt(args[++i], 10);
        break;
      case "--viewbox":
        result.viewbox = parseInt(args[++i], 10);
        break;
      case "--output":
      case "-o":
        result.output = args[++i];
        break;
      case "--output-dir":
        result.outputDir = args[++i];
        break;
      case "--batch":
        result.batch = parseInt(args[++i], 10);
        break;
      case "--sizes":
        result.sizes = args[++i];
        break;
      case "--list-styles":
        result.listStyles = true;
        break;
      case "--list-categories":
        result.listCategories = true;
        break;
    }
  }

  return result;
}

async function main(): Promise<void> {
  await loadGemini();

  const args = parseArgs(process.argv);

  if (args.listStyles) {
    console.log("Available icon styles:");
    for (const [style, desc] of Object.entries(ICON_STYLES)) {
      console.log(`  ${style}: ${desc.slice(0, 70)}...`);
    }
    return;
  }

  if (args.listCategories) {
    console.log("Available icon categories:");
    for (const [cat, desc] of Object.entries(ICON_CATEGORIES)) {
      console.log(`  ${cat}: ${desc}`);
    }
    return;
  }

  if (!args.prompt && !args.name) {
    console.error("Error: Either --prompt or --name is required");
    process.exit(1);
  }

  const prompt = args.prompt || args.name!;

  // Multi-size mode
  if (args.sizes) {
    const sizes = args.sizes.split(",").map((s) => parseInt(s.trim(), 10));
    await generateSizes(
      prompt,
      sizes,
      args.style,
      args.color,
      args.outputDir || "./icons",
      args.name,
    );
  }
  // Batch mode
  else if (args.batch) {
    const outputDir = args.outputDir || "./icons";
    await generateBatch(
      prompt,
      args.batch,
      outputDir,
      args.style,
      args.color,
      args.viewbox,
      args.name,
    );
  }
  // Single icon
  else {
    await generateIcon(
      prompt,
      args.style,
      args.category,
      args.name,
      args.color,
      args.size,
      args.output,
      args.viewbox,
    );
  }
}

main();
