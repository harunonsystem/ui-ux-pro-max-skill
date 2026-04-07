#!/usr/bin/env npx tsx
/**
 * Logo Generation Script using Gemini Nano Banana API
 * Uses Gemini 2.5 Flash Image and Gemini 3 Pro Image Preview models
 *
 * Models:
 * - Nano Banana (default): gemini-2.5-flash-image - fast, high-volume, low-latency
 * - Nano Banana Pro (--pro): gemini-3-pro-image-preview - professional quality, advanced reasoning
 *
 * Usage:
 *   npx tsx generate.ts --prompt "tech startup logo minimalist blue"
 *   npx tsx generate.ts --prompt "coffee shop vintage badge" --style vintage --output logo.png
 *   npx tsx generate.ts --brand "TechFlow" --industry tech --style minimalist
 *   npx tsx generate.ts --brand "TechFlow" --pro
 *
 * Batch mode:
 *   npx tsx generate.ts --brand "Unikorn" --batch 9 --output-dir ./logos --pro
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
const GEMINI_FLASH = "gemini-2.5-flash-image"; // Nano Banana
const GEMINI_PRO = "gemini-3-pro-image-preview"; // Nano Banana Pro

const ASPECT_RATIOS = ["1:1", "16:9", "9:16", "4:3", "3:4"] as const;
type AspectRatio = (typeof ASPECT_RATIOS)[number];
const DEFAULT_ASPECT_RATIO: AspectRatio = "1:1";

const LOGO_PROMPT_TEMPLATE = `Generate a professional logo image: {prompt}

Style requirements:
- Clean vector-style illustration suitable for a logo
- Simple, scalable design that works at any size
- Clear silhouette and recognizable shape
- Professional quality suitable for business use
- Centered composition on plain white or transparent background
- No text unless specifically requested
- High contrast and clear edges
- Square format, perfectly centered
- Output as a clean, high-quality logo image
`;

const STYLE_MODIFIERS: Record<string, string> = {
  minimalist:
    "minimalist, simple geometric shapes, clean lines, lots of white space, single color or limited palette",
  vintage: "vintage, retro, badge style, distressed texture, heritage feel, warm earth tones",
  modern: "modern, sleek, gradient colors, tech-forward, innovative feel",
  luxury: "luxury, elegant, gold accents, refined, premium feel, serif typography",
  playful: "playful, fun, colorful, friendly, approachable, rounded shapes",
  corporate: "corporate, professional, trustworthy, stable, conservative colors",
  organic: "organic, natural, flowing lines, earth tones, sustainable feel",
  geometric: "geometric, abstract, mathematical precision, symmetrical",
  "hand-drawn": "hand-drawn, artisan, sketch-like, authentic, imperfect lines",
  "3d": "3D, dimensional, depth, shadows, isometric perspective",
  abstract:
    "abstract mark, conceptual, symbolic, non-literal representation, artistic interpretation",
  lettermark:
    "lettermark, single letter or initials, typographic, monogram style, distinctive character",
  wordmark: "wordmark, logotype, custom typography, brand name as logo, distinctive lettering",
  emblem: "emblem, badge, crest style, enclosed design, traditional, authoritative feel",
  mascot: "mascot, character, friendly face, personified, memorable figure",
  gradient: "gradient, color transition, vibrant, modern digital feel, smooth color flow",
  lineart: "line art, single stroke, continuous line, elegant simplicity, wire-frame style",
  "negative-space":
    "negative space, clever use of white space, hidden meaning, dual imagery, optical illusion",
};

const INDUSTRY_PROMPTS: Record<string, string> = {
  tech: "technology company, digital, innovative, modern, circuit-like elements",
  healthcare: "healthcare, medical, caring, trust, cross or heart symbol",
  finance: "financial services, stable, trustworthy, growth, upward elements",
  food: "food and beverage, appetizing, warm colors, welcoming",
  fashion: "fashion brand, elegant, stylish, refined, artistic",
  fitness: "fitness and sports, dynamic, energetic, powerful, movement",
  eco: "eco-friendly, sustainable, natural, green, leaf or earth elements",
  education: "education, knowledge, growth, learning, book or cap symbol",
  "real-estate": "real estate, property, home, roof or building silhouette",
  creative: "creative agency, artistic, unique, expressive, colorful",
};

function enhancePrompt(
  basePrompt: string,
  style?: string | null,
  industry?: string | null,
  brandName?: string | null,
): string {
  const promptParts: string[] = [basePrompt];

  if (style && style in STYLE_MODIFIERS) {
    promptParts.push(STYLE_MODIFIERS[style]);
  }

  if (industry && industry in INDUSTRY_PROMPTS) {
    promptParts.push(INDUSTRY_PROMPTS[industry]);
  }

  if (brandName) {
    promptParts.unshift(`Logo for '${brandName}':`);
  }

  const combined = promptParts.join(", ");
  return LOGO_PROMPT_TEMPLATE.replace("{prompt}", combined);
}

async function generateLogo(
  prompt: string,
  style?: string | null,
  industry?: string | null,
  brandName?: string | null,
  outputPath?: string | null,
  usePro = false,
  aspectRatio?: string | null,
): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Error: GEMINI_API_KEY not set");
    console.error("Set it with: export GEMINI_API_KEY='your-key'");
    return null;
  }

  const genAI = new GoogleGenerativeAI(apiKey);

  const fullPrompt = enhancePrompt(prompt, style, industry, brandName);

  const modelName = usePro ? GEMINI_PRO : GEMINI_FLASH;
  const modelLabel = usePro
    ? "Nano Banana Pro (gemini-3-pro-image-preview)"
    : "Nano Banana (gemini-2.5-flash-image)";

  const ratio =
    aspectRatio && (ASPECT_RATIOS as readonly string[]).includes(aspectRatio)
      ? aspectRatio
      : DEFAULT_ASPECT_RATIO;

  console.log(`Generating logo with ${modelLabel}...`);
  console.log(`Aspect ratio: ${ratio}`);
  console.log(`Prompt: ${fullPrompt.slice(0, 150)}...`);
  console.log();

  try {
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: {
        responseModalities: ["IMAGE", "TEXT"],
        imageConfig: {
          aspectRatio: ratio,
        },
      } as any,
      safetySettings: [
        {
          category: "HARM_CATEGORY_HATE_SPEECH" as any,
          threshold: "BLOCK_LOW_AND_ABOVE" as any,
        },
        {
          category: "HARM_CATEGORY_DANGEROUS_CONTENT" as any,
          threshold: "BLOCK_LOW_AND_ABOVE" as any,
        },
        {
          category: "HARM_CATEGORY_SEXUALLY_EXPLICIT" as any,
          threshold: "BLOCK_LOW_AND_ABOVE" as any,
        },
        {
          category: "HARM_CATEGORY_HARASSMENT" as any,
          threshold: "BLOCK_LOW_AND_ABOVE" as any,
        },
      ],
    });

    const response = await model.generateContent(fullPrompt);
    const result = response.response;

    // Extract image from response
    let imageData: Uint8Array | null = null;
    const candidates = result.candidates;
    if (candidates && candidates[0]?.content?.parts) {
      for (const part of candidates[0].content.parts) {
        if (part.inlineData && part.inlineData.mimeType?.startsWith("image/")) {
          imageData = Buffer.from(part.inlineData.data, "base64");
          break;
        }
      }
    }

    if (!imageData) {
      console.log("No image generated. The model may not have produced an image.");
      console.log("Try a different prompt or check if the model supports image generation.");
      return null;
    }

    // Determine output path
    if (!outputPath) {
      const timestamp = new Date()
        .toISOString()
        .replace(/[-:T]/g, "")
        .slice(0, 15)
        .replace(/(\d{8})(\d{6})/, "$1_$2");
      const brandSlug = brandName ? brandName.toLowerCase().replace(/ /g, "_") : "logo";
      outputPath = `${brandSlug}_${timestamp}.png`;
    }

    fs.writeFileSync(outputPath, imageData);
    console.log(`Logo saved to: ${outputPath}`);
    return outputPath;
  } catch (e: any) {
    console.error(`Error generating logo: ${e.message || e}`);
    return null;
  }
}

async function generateBatch(
  prompt: string,
  brandName: string,
  count: number,
  outputDir: string,
  usePro = false,
  brandContext?: string | null,
  aspectRatio?: string | null,
): Promise<string[]> {
  const batchStyles: [string, string][] = [
    ["minimalist", "Clean, simple geometric shape with minimal details"],
    ["modern", "Sleek gradient with tech-forward aesthetic"],
    ["geometric", "Abstract geometric patterns, mathematical precision"],
    ["gradient", "Vibrant color transitions, modern digital feel"],
    ["abstract", "Conceptual symbolic representation"],
    ["lettermark", "Stylized letter 'U' as monogram"],
    ["negative-space", "Clever use of negative space, hidden meaning"],
    ["lineart", "Single stroke continuous line design"],
    ["3d", "Dimensional design with depth and shadows"],
  ];

  fs.mkdirSync(outputDir, { recursive: true });

  const results: string[] = [];
  const modelLabel = usePro ? "Pro" : "Flash";
  const ratio =
    aspectRatio && (ASPECT_RATIOS as readonly string[]).includes(aspectRatio)
      ? aspectRatio
      : DEFAULT_ASPECT_RATIO;

  console.log(`\n${"=".repeat(60)}`);
  console.log(`  BATCH LOGO GENERATION: ${brandName}`);
  console.log(`  Model: Nano Banana ${modelLabel}`);
  console.log(`  Aspect Ratio: ${ratio}`);
  console.log(`  Variants: ${count}`);
  console.log(`  Output: ${outputDir}`);
  console.log(`${"=".repeat(60)}\n`);

  const total = Math.min(count, batchStyles.length);
  for (let i = 0; i < total; i++) {
    const [styleKey, styleDesc] = batchStyles[i];

    let enhancedPrompt = `${prompt}, ${styleDesc}`;
    if (brandContext) {
      enhancedPrompt = `${brandContext}, ${enhancedPrompt}`;
    }

    const filename = `${brandName.toLowerCase().replace(/ /g, "_")}_${styleKey}_${String(i + 1).padStart(2, "0")}.png`;
    const outPath = path.join(outputDir, filename);

    console.log(`[${i + 1}/${count}] Generating ${styleKey} variant...`);

    const result = await generateLogo(
      enhancedPrompt,
      styleKey,
      "tech",
      brandName,
      outPath,
      usePro,
      aspectRatio,
    );

    if (result) {
      results.push(result);
      console.log(`  ✓ Saved: ${filename}\n`);
    } else {
      console.log(`  ✗ Failed: ${styleKey}\n`);
    }

    // Rate limiting between requests
    if (i < count - 1) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }

  console.log(`\n${"=".repeat(60)}`);
  console.log(`  BATCH COMPLETE: ${results.length}/${count} logos generated`);
  console.log(`${"=".repeat(60)}\n`);

  return results;
}

// ============ CLI ============
interface CliArgs {
  prompt?: string;
  brand?: string;
  style?: string;
  industry?: string;
  output?: string;
  outputDir?: string;
  batch?: number;
  brandContext?: string;
  pro: boolean;
  aspectRatio: string;
  listStyles: boolean;
  listIndustries: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args = argv.slice(2);
  const result: CliArgs = {
    pro: false,
    aspectRatio: DEFAULT_ASPECT_RATIO,
    listStyles: false,
    listIndustries: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case "--prompt":
      case "-p":
        result.prompt = args[++i];
        break;
      case "--brand":
      case "-b":
        result.brand = args[++i];
        break;
      case "--style":
      case "-s":
        result.style = args[++i];
        break;
      case "--industry":
      case "-i":
        result.industry = args[++i];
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
      case "--brand-context":
        result.brandContext = args[++i];
        break;
      case "--pro":
        result.pro = true;
        break;
      case "--aspect-ratio":
      case "-r":
        result.aspectRatio = args[++i];
        break;
      case "--list-styles":
        result.listStyles = true;
        break;
      case "--list-industries":
        result.listIndustries = true;
        break;
    }
  }

  return result;
}

async function main(): Promise<void> {
  await loadGemini();

  const args = parseArgs(process.argv);

  if (args.listStyles) {
    console.log("Available styles:");
    for (const [style, desc] of Object.entries(STYLE_MODIFIERS)) {
      console.log(`  ${style}: ${desc.slice(0, 60)}...`);
    }
    return;
  }

  if (args.listIndustries) {
    console.log("Available industries:");
    for (const [industry, desc] of Object.entries(INDUSTRY_PROMPTS)) {
      console.log(`  ${industry}: ${desc.slice(0, 60)}...`);
    }
    return;
  }

  if (!args.prompt && !args.brand) {
    console.error("Error: Either --prompt or --brand is required");
    process.exit(1);
  }

  const prompt = args.prompt || "professional logo";

  // Batch mode
  if (args.batch) {
    const outputDir =
      args.outputDir || `./${(args.brand || "logo").toLowerCase().replace(/ /g, "_")}_logos`;
    await generateBatch(
      prompt,
      args.brand || "Logo",
      args.batch,
      outputDir,
      args.pro,
      args.brandContext,
      args.aspectRatio,
    );
  } else {
    await generateLogo(
      prompt,
      args.style,
      args.industry,
      args.brand,
      args.output,
      args.pro,
      args.aspectRatio,
    );
  }
}

main();
