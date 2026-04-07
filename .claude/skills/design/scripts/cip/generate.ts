#!/usr/bin/env npx tsx
/**
 * CIP Design Generator - Generate corporate identity mockups using Gemini Nano Banana
 *
 * Uses Gemini's native image generation (Nano Banana Flash/Pro) for high-quality mockups.
 * Supports text-and-image-to-image generation for using actual brand logos.
 *
 * - gemini-2.5-flash-image: Fast generation, cost-effective (default)
 * - gemini-3-pro-image-preview: Pro quality, 4K text rendering
 *
 * Image Editing (text-and-image-to-image):
 *   When --logo is provided, the script uses Gemini's image editing capability
 *   to incorporate the actual logo into CIP mockups instead of generating one.
 */

import * as fs from "fs";
import * as path from "path";
import { search, getCipBrief } from "./core";

// Model options
const MODELS: Record<string, string> = {
  flash: "gemini-2.5-flash-image", // Nano Banana Flash - fast, default
  pro: "gemini-3-pro-image-preview", // Nano Banana Pro - quality, 4K text
};
const DEFAULT_MODEL = "flash";

interface PromptData {
  prompt: string;
  deliverable: string;
  style: string;
  brand: string;
  colors: string;
  mockup_context: string;
  logo_placement: string;
}

interface LogoImageInfo {
  base64Data: string;
  mimeType: string;
  width?: number;
  height?: number;
}

function loadLogoImage(logoPath: string): LogoImageInfo | null {
  const resolvedPath = path.resolve(logoPath);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`Error: Logo file not found: ${resolvedPath}`);
    return null;
  }

  try {
    const data = fs.readFileSync(resolvedPath);
    const ext = path.extname(resolvedPath).toLowerCase();
    const mimeTypes: Record<string, string> = {
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".webp": "image/webp",
      ".gif": "image/gif",
    };
    const mimeType = mimeTypes[ext] ?? "image/png";
    return {
      base64Data: data.toString("base64"),
      mimeType,
    };
  } catch (e) {
    console.error(`Error loading logo: ${e}`);
    return null;
  }
}

// Load environment variables
function loadEnv(): void {
  const envPaths = [
    path.resolve(__dirname, "..", "..", ".env"),
    path.join(process.env.HOME ?? "", ".claude", "skills", ".env"),
    path.join(process.env.HOME ?? "", ".claude", ".env"),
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
          // Strip surrounding quotes
          if (
            (value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))
          ) {
            value = value.slice(1, -1);
          }
          if (!(key in process.env)) {
            process.env[key] = value;
          }
        }
      }
    }
  }
}

loadEnv();

function buildCipPrompt(
  deliverable: string,
  brandName: string,
  style?: string | null,
  industry?: string | null,
  mockup?: string | null,
  useLogoImage = false,
): PromptData {
  // Get deliverable details
  const deliverableInfo = search(deliverable, "deliverable", 1);
  const deliverableData = deliverableInfo.results?.[0] ?? {};

  // Get style details
  const styleInfo = style ? search(style || "corporate minimal", "style", 1) : { results: [] };
  const styleData = styleInfo.results?.[0] ?? {};

  // Get industry details
  const industryInfo = industry ? search(industry || "technology", "industry", 1) : { results: [] };
  const industryData = industryInfo.results?.[0] ?? {};

  // Get mockup context
  let mockupContext = deliverableData["Mockup Context"] || "clean professional";
  if (mockup) {
    const mockupInfo = search(mockup, "mockup", 1);
    if (mockupInfo.results && mockupInfo.results.length > 0) {
      const mockupData = mockupInfo.results[0];
      mockupContext = mockupData["Scene Description"] || mockupContext;
    }
  }

  // Build prompt components
  const deliverableName = deliverableData["Deliverable"] || deliverable;
  const description = deliverableData["Description"] || "";
  const _dimensions = deliverableData["Dimensions"] || "";
  const logoPlacement = deliverableData["Logo Placement"] || "center";

  const styleName = styleData["Style Name"] || style || "corporate";
  const primaryColors =
    styleData["Primary Colors"] || industryData["Primary Colors"] || "#0F172A #FFFFFF";
  const typography = styleData["Typography"] || industryData["Typography"] || "clean sans-serif";
  const materials = styleData["Materials"] || "premium quality";
  const finishes = styleData["Finishes"] || "professional";

  const mood = styleData["Mood"] || industryData["Mood"] || "professional";

  // Construct the prompt - different for image editing vs pure generation
  let promptParts: string[];

  if (useLogoImage) {
    promptParts = [
      `Create a professional corporate identity mockup photograph of a ${deliverableName}`,
      `Use the EXACT logo from the provided image - do NOT modify or recreate the logo`,
      `The logo MUST appear exactly as shown in the input image`,
      `Place the logo on the ${deliverableName} at: ${logoPlacement}`,
      `Brand name: '${brandName}'`,
      description || "",
      `Design style: ${styleName}`,
      `Color scheme matching the logo colors`,
      `Materials: ${materials} with ${finishes} finish`,
      `Setting: ${mockupContext}`,
      `Mood: ${mood}`,
      "Photorealistic product photography",
      "Soft natural lighting, professional studio quality",
      "8K resolution, sharp details",
    ];
  } else {
    promptParts = [
      `Professional corporate identity mockup photograph`,
      `showing ${deliverableName} for brand '${brandName}'`,
      description || "",
      `${styleName} design style`,
      `using colors ${primaryColors}`,
      `${typography} typography`,
      `logo placement: ${logoPlacement}`,
      `${materials} materials with ${finishes} finish`,
      `${mockupContext} setting`,
      `${mood} mood`,
      "photorealistic product photography",
      "soft natural lighting",
      "high quality professional shot",
      "8k resolution detailed",
    ];
  }

  const prompt = promptParts.filter((p) => p).join(", ");

  return {
    prompt,
    deliverable: deliverableName,
    style: styleName,
    brand: brandName,
    colors: primaryColors,
    mockup_context: mockupContext,
    logo_placement: logoPlacement,
  };
}

async function generateWithNanoBanana(
  promptData: PromptData,
  outputDir?: string | null,
  modelKey = "flash",
  aspectRatio = "1:1",
  logoImage?: LogoImageInfo | null,
): Promise<string | null> {
  let GoogleGenerativeAI: any;
  try {
    const module = await import("@google/generative-ai");
    GoogleGenerativeAI = module.GoogleGenerativeAI;
  } catch {
    console.error("Error: @google/generative-ai package not installed.");
    console.error("Install with: npm install @google/generative-ai");
    return null;
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    console.error("Error: GEMINI_API_KEY or GOOGLE_API_KEY not set");
    return null;
  }

  const genAI = new GoogleGenerativeAI(apiKey);

  const prompt = promptData.prompt;
  const modelName = MODELS[modelKey] ?? MODELS[DEFAULT_MODEL];

  // Determine mode
  const mode = logoImage ? "image-editing" : "text-to-image";

  console.log(`\n🎨 Generating CIP mockup...`);
  console.log(`   Mode: ${mode}`);
  console.log(`   Deliverable: ${promptData.deliverable}`);
  console.log(`   Brand: ${promptData.brand}`);
  console.log(`   Style: ${promptData.style}`);
  console.log(`   Model: ${modelName}`);
  console.log(`   Context: ${promptData.mockup_context}`);
  if (logoImage) {
    console.log(`   Logo: Using provided image`);
  }

  try {
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: {
        responseModalities: ["IMAGE"],
        imageConfig: { aspectRatio },
      } as any,
    });

    // Build contents
    const parts: any[] = [{ text: prompt }];
    if (logoImage) {
      parts.push({
        inlineData: {
          mimeType: logoImage.mimeType,
          data: logoImage.base64Data,
        },
      });
    }

    const response = await model.generateContent(parts);
    const result = response.response;

    // Extract image from response
    if (result.candidates && result.candidates[0]?.content?.parts) {
      for (const part of result.candidates[0].content.parts) {
        if (part.inlineData) {
          // Save image
          const resolvedOutputDir = outputDir || process.cwd();
          if (!fs.existsSync(resolvedOutputDir)) {
            fs.mkdirSync(resolvedOutputDir, { recursive: true });
          }

          const now = new Date();
          const timestamp = now.toISOString().replace(/[-:T]/g, "").slice(0, 15).replace(".", "_");
          const brandSlug = promptData.brand.toLowerCase().replace(/\s+/g, "-");
          const deliverableSlug = promptData.deliverable.toLowerCase().replace(/\s+/g, "-");
          const filename = `${brandSlug}-${deliverableSlug}-${timestamp}.png`;
          const filepath = path.join(resolvedOutputDir, filename);

          const imageData = Buffer.from(part.inlineData.data, "base64");
          fs.writeFileSync(filepath, imageData);

          console.log(`\n✅ Generated: ${filepath}`);
          return filepath;
        }
      }
    }

    console.log("No image generated in response");
    return null;
  } catch (e) {
    console.error(`Error generating image: ${e}`);
    return null;
  }
}

async function generateCipSet(
  brandName: string,
  industry: string,
  style?: string | null,
  deliverables?: string[] | null,
  outputDir?: string | null,
  modelKey = "flash",
  logoPath?: string | null,
  aspectRatio = "1:1",
): Promise<Array<{ deliverable: string; filepath: string; prompt: string }>> {
  // Load logo image if provided
  let logoImage: LogoImageInfo | null = null;
  if (logoPath) {
    logoImage = loadLogoImage(logoPath);
    if (!logoImage) {
      console.log("Warning: Could not load logo, falling back to text-to-image mode");
    }
  }

  // Get CIP brief for the brand
  const brief = getCipBrief(brandName, industry, style);

  // Default deliverables if not specified
  if (!deliverables || deliverables.length === 0) {
    deliverables = ["business card", "letterhead", "office signage", "vehicle", "polo shirt"];
  }

  const results: Array<{ deliverable: string; filepath: string; prompt: string }> = [];
  for (const deliverable of deliverables) {
    const promptData = buildCipPrompt(
      deliverable,
      brandName,
      brief.style?.["Style Name"] ?? null,
      industry,
      null,
      logoImage !== null,
    );

    const filepath = await generateWithNanoBanana(
      promptData,
      outputDir,
      modelKey,
      aspectRatio,
      logoImage,
    );

    if (filepath) {
      results.push({
        deliverable,
        filepath,
        prompt: promptData.prompt,
      });
    }
  }

  return results;
}

function checkLogoRequired(brandName: string, skipPrompt: boolean): string {
  if (skipPrompt) return "continue";

  console.log(`\n⚠️  No logo image provided for '${brandName}'`);
  console.log("   Without a logo, AI will generate its own interpretation of the brand logo.");
  console.log("");
  console.log("   Options:");
  console.log("   1. Continue without logo (AI-generated logo interpretation)");
  console.log("   2. Generate a logo first using 'logo-design' skill");
  console.log("   3. Exit and provide a logo path with --logo");
  console.log("");

  // In non-interactive mode, default to continue
  // For interactive mode, we'd need readline, but CLI scripts typically run non-interactively
  return "continue";
}

function parseArgs(argv: string[]): {
  brand: string;
  logo?: string;
  deliverable?: string;
  deliverables?: string;
  industry: string;
  style?: string;
  mockup?: string;
  set: boolean;
  output?: string;
  model: string;
  ratio: string;
  promptOnly: boolean;
  json: boolean;
  noLogoPrompt: boolean;
} {
  const args = argv.slice(2);
  let brand = "";
  let logo: string | undefined;
  let deliverable: string | undefined;
  let deliverables: string | undefined;
  let industry = "technology";
  let style: string | undefined;
  let mockup: string | undefined;
  let set = false;
  let output: string | undefined;
  let model = "flash";
  let ratio = "1:1";
  let promptOnly = false;
  let json = false;
  let noLogoPrompt = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--brand" || arg === "-b") brand = args[++i];
    else if (arg === "--logo" || arg === "-l") logo = args[++i];
    else if (arg === "--deliverable" || arg === "-d") deliverable = args[++i];
    else if (arg === "--deliverables") deliverables = args[++i];
    else if (arg === "--industry" || arg === "-i") industry = args[++i];
    else if (arg === "--style" || arg === "-s") style = args[++i];
    else if (arg === "--mockup" || arg === "-m") mockup = args[++i];
    else if (arg === "--set") set = true;
    else if (arg === "--output" || arg === "-o") output = args[++i];
    else if (arg === "--model") model = args[++i];
    else if (arg === "--ratio") ratio = args[++i];
    else if (arg === "--prompt-only") promptOnly = true;
    else if (arg === "--json" || arg === "-j") json = true;
    else if (arg === "--no-logo-prompt") noLogoPrompt = true;
  }

  if (!brand) {
    console.error("Error: --brand is required");
    console.error("Usage: npx tsx generate.ts --brand <name> [options]");
    process.exit(1);
  }

  return {
    brand,
    logo,
    deliverable,
    deliverables,
    industry,
    style,
    mockup,
    set,
    output,
    model,
    ratio,
    promptOnly,
    json,
    noLogoPrompt,
  };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv);

  // Check if logo is provided
  let logoImage: LogoImageInfo | null = null;
  if (args.logo) {
    logoImage = loadLogoImage(args.logo);
    if (!logoImage) {
      console.error("Error: Could not load logo image");
      process.exit(1);
    }
  } else if (!args.promptOnly) {
    const action = checkLogoRequired(args.brand, args.noLogoPrompt);
    if (action === "generate") {
      console.log("\n💡 To generate a logo, use the logo-design skill:");
      console.log(
        `   npx tsx ~/.claude/skills/design/scripts/logo/generate.ts --brand "${args.brand}" --industry "${args.industry}"`,
      );
      console.log("\n   Then re-run this command with --logo <generated_logo.png>");
      process.exit(0);
    } else if (action === "exit") {
      console.log("\n   Provide logo with: --logo /path/to/your/logo.png");
      process.exit(0);
    }
  }

  const useLogo = logoImage !== null;

  if (args.set || args.deliverables) {
    // Generate multiple deliverables
    const deliverableList = args.deliverables ? args.deliverables.split(",") : undefined;

    if (args.promptOnly) {
      const items = deliverableList || [
        "business card",
        "letterhead",
        "office signage",
        "vehicle",
        "polo shirt",
      ];
      const results: PromptData[] = [];
      for (const d of items) {
        const promptData = buildCipPrompt(
          d,
          args.brand,
          args.style,
          args.industry,
          args.mockup,
          useLogo,
        );
        results.push(promptData);
      }
      if (args.json) {
        console.log(JSON.stringify(results, null, 2));
      } else {
        for (const r of results) {
          console.log(`\n${r.deliverable}:\n${r.prompt}\n`);
        }
      }
    } else {
      const results = await generateCipSet(
        args.brand,
        args.industry,
        args.style,
        deliverableList,
        args.output,
        args.model,
        args.logo,
        args.ratio,
      );
      if (args.json) {
        console.log(JSON.stringify(results, null, 2));
      } else {
        console.log(`\n✅ Generated ${results.length} CIP mockups`);
      }
    }
  } else {
    // Generate single deliverable
    const deliverable = args.deliverable || "business card";
    const promptData = buildCipPrompt(
      deliverable,
      args.brand,
      args.style,
      args.industry,
      args.mockup,
      useLogo,
    );

    if (args.promptOnly) {
      if (args.json) {
        console.log(JSON.stringify(promptData, null, 2));
      } else {
        console.log(`\nPrompt:\n${promptData.prompt}`);
      }
    } else {
      const filepath = await generateWithNanoBanana(
        promptData,
        args.output,
        args.model,
        args.ratio,
        logoImage,
      );
      if (args.json) {
        console.log(JSON.stringify({ filepath, ...promptData }, null, 2));
      }
    }
  }
}

main();
