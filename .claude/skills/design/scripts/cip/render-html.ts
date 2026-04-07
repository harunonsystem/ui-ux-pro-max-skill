#!/usr/bin/env npx tsx
/**
 * CIP HTML Presentation Renderer
 *
 * Generates a professional HTML presentation from CIP mockup images
 * with detailed descriptions, concepts, and brand guidelines.
 */

import * as fs from "fs";
import * as path from "path";
import { getCipBrief } from "./core";

// Deliverable descriptions for presentation
const DELIVERABLE_INFO: Record<
  string,
  { title: string; concept: string; purpose: string; specs: string }
> = {
  "business card": {
    title: "Business Card",
    concept: "First impression touchpoint for professional networking",
    purpose: "Creates memorable brand recall during business exchanges",
    specs: "Standard 3.5 x 2 inches, premium paper stock",
  },
  letterhead: {
    title: "Letterhead",
    concept: "Official correspondence identity",
    purpose: "Establishes credibility and professionalism in written communications",
    specs: "A4/Letter size, digital and print versions",
  },
  "document template": {
    title: "Document Template",
    concept: "Branded document system for internal and external use",
    purpose: "Ensures consistent brand representation across all documents",
    specs: "Multiple formats: Word, PDF, Google Docs compatible",
  },
  "reception signage": {
    title: "Reception Signage",
    concept: "Brand presence in physical office environment",
    purpose: "Creates strong first impression for visitors and reinforces brand identity",
    specs: "3D dimensional letters, backlit LED options, premium materials",
  },
  "office signage": {
    title: "Office Signage",
    concept: "Wayfinding and brand presence system",
    purpose: "Guides visitors while maintaining consistent brand experience",
    specs: "Modular system with directional and informational signs",
  },
  "polo shirt": {
    title: "Polo Shirt",
    concept: "Professional team apparel",
    purpose: "Creates unified team identity and brand ambassadorship",
    specs: "Premium pique cotton, embroidered logo on left chest",
  },
  "t-shirt": {
    title: "T-Shirt",
    concept: "Casual brand apparel",
    purpose: "Extends brand reach through everyday wear and promotional events",
    specs: "High-quality cotton, screen print or embroidery options",
  },
  vehicle: {
    title: "Vehicle Branding",
    concept: "Mobile brand advertising",
    purpose: "Transforms fleet into moving billboards for maximum visibility",
    specs: "Partial or full wrap, vinyl graphics, weather-resistant",
  },
  van: {
    title: "Van Branding",
    concept: "Commercial vehicle identity",
    purpose: "Professional fleet presence for service and delivery operations",
    specs: "Full wrap design, high-visibility contact information",
  },
  car: {
    title: "Car Branding",
    concept: "Executive vehicle identity",
    purpose: "Professional presence for corporate and sales teams",
    specs: "Subtle branding, door panels and rear window",
  },
  envelope: {
    title: "Envelope",
    concept: "Branded mail correspondence",
    purpose: "Extends brand identity to all outgoing mail",
    specs: "DL, C4, C5 sizes with logo placement",
  },
  folder: {
    title: "Presentation Folder",
    concept: "Document organization with brand identity",
    purpose: "Professional presentation of proposals and materials",
    specs: "A4/Letter pocket folder with die-cut design",
  },
};

function getImageBase64(imagePath: string): string | null {
  try {
    const data = fs.readFileSync(imagePath);
    return data.toString("base64");
  } catch (e) {
    console.log(`Warning: Could not load image ${imagePath}: ${e}`);
    return null;
  }
}

function getDeliverableInfo(filename: string): {
  title: string;
  concept: string;
  purpose: string;
  specs: string;
} {
  const filenameLower = filename.toLowerCase();
  for (const [key, info] of Object.entries(DELIVERABLE_INFO)) {
    if (
      filenameLower.includes(key.replace(/ /g, "-")) ||
      filenameLower.includes(key.replace(/ /g, "_"))
    ) {
      return info;
    }
  }
  // Default info
  return {
    title: filename
      .replace(/-/g, " ")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase()),
    concept: "Brand identity application",
    purpose: "Extends brand presence across touchpoints",
    specs: "Custom specifications",
  };
}

function generateHtml(
  brandName: string,
  industry: string,
  imagesDir: string,
  outputPath?: string | null,
  style?: string | null,
): string | null {
  const resolvedImagesDir = path.resolve(imagesDir);
  if (!fs.existsSync(resolvedImagesDir)) {
    console.error(`Error: Directory not found: ${resolvedImagesDir}`);
    return null;
  }

  // Get all PNG images
  const images = fs
    .readdirSync(resolvedImagesDir)
    .filter((f) => f.toLowerCase().endsWith(".png"))
    .sort()
    .map((f) => path.join(resolvedImagesDir, f));

  if (images.length === 0) {
    console.error(`Error: No PNG images found in ${resolvedImagesDir}`);
    return null;
  }

  // Get CIP brief for brand info
  const brief = getCipBrief(brandName, industry, style);
  const styleInfo = brief.style ?? {};
  const industryInfo = brief.industry ?? {};

  const now = new Date();
  const dateStr = now.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  // Build HTML
  const htmlParts: string[] = [
    `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${brandName} - Corporate Identity Program</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
            background: #0a0a0a;
            color: #ffffff;
            line-height: 1.6;
        }
        .hero {
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            text-align: center;
            padding: 4rem 2rem;
            background: linear-gradient(135deg, #1a1a2e 0%, #0a0a0a 100%);
        }
        .hero h1 {
            font-size: 4rem;
            font-weight: 700;
            letter-spacing: -0.02em;
            margin-bottom: 1rem;
            background: linear-gradient(135deg, #ffffff 0%, #888888 100%);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }
        .hero .subtitle {
            font-size: 1.5rem;
            color: #888;
            margin-bottom: 3rem;
        }
        .hero .meta {
            display: flex;
            gap: 3rem;
            flex-wrap: wrap;
            justify-content: center;
        }
        .hero .meta-item {
            text-align: center;
        }
        .hero .meta-label {
            font-size: 0.75rem;
            text-transform: uppercase;
            letter-spacing: 0.1em;
            color: #666;
            margin-bottom: 0.5rem;
        }
        .hero .meta-value {
            font-size: 1rem;
            color: #ccc;
        }
        .section {
            padding: 6rem 2rem;
            max-width: 1400px;
            margin: 0 auto;
        }
        .section-title {
            font-size: 2.5rem;
            font-weight: 600;
            margin-bottom: 1rem;
            color: #fff;
        }
        .section-subtitle {
            font-size: 1.1rem;
            color: #888;
            margin-bottom: 4rem;
            max-width: 600px;
        }
        .deliverable {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 4rem;
            margin-bottom: 8rem;
            align-items: center;
        }
        .deliverable:nth-child(even) {
            direction: rtl;
        }
        .deliverable:nth-child(even) > * {
            direction: ltr;
        }
        .deliverable-image {
            position: relative;
            border-radius: 16px;
            overflow: hidden;
            box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
        }
        .deliverable-image img {
            width: 100%;
            height: auto;
            display: block;
        }
        .deliverable-content {
            padding: 2rem 0;
        }
        .deliverable-title {
            font-size: 2rem;
            font-weight: 600;
            margin-bottom: 1rem;
            color: #fff;
        }
        .deliverable-concept {
            font-size: 1.1rem;
            color: #aaa;
            margin-bottom: 1.5rem;
            font-style: italic;
        }
        .deliverable-purpose {
            font-size: 1rem;
            color: #888;
            margin-bottom: 1.5rem;
            line-height: 1.8;
        }
        .deliverable-specs {
            display: inline-block;
            padding: 0.5rem 1rem;
            background: rgba(255, 255, 255, 0.05);
            border-radius: 8px;
            font-size: 0.85rem;
            color: #666;
        }
        .color-palette {
            display: flex;
            gap: 1rem;
            margin-top: 2rem;
        }
        .color-swatch {
            width: 60px;
            height: 60px;
            border-radius: 12px;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        }
        .footer {
            text-align: center;
            padding: 4rem 2rem;
            border-top: 1px solid #222;
            color: #666;
        }
        .footer p {
            margin-bottom: 0.5rem;
        }
        @media (max-width: 900px) {
            .hero h1 {
                font-size: 2.5rem;
            }
            .deliverable {
                grid-template-columns: 1fr;
                gap: 2rem;
            }
            .deliverable:nth-child(even) {
                direction: ltr;
            }
        }
    </style>
</head>
<body>
    <section class="hero">
        <h1>${brandName}</h1>
        <p class="subtitle">Corporate Identity Program</p>
        <div class="meta">
            <div class="meta-item">
                <div class="meta-label">Industry</div>
                <div class="meta-value">${industryInfo["Industry"] || industry.charAt(0).toUpperCase() + industry.slice(1)}</div>
            </div>
            <div class="meta-item">
                <div class="meta-label">Style</div>
                <div class="meta-value">${styleInfo["Style Name"] || "Corporate"}</div>
            </div>
            <div class="meta-item">
                <div class="meta-label">Mood</div>
                <div class="meta-value">${styleInfo["Mood"] || "Professional"}</div>
            </div>
            <div class="meta-item">
                <div class="meta-label">Deliverables</div>
                <div class="meta-value">${images.length} Items</div>
            </div>
        </div>
    </section>

    <section class="section">
        <h2 class="section-title">Brand Applications</h2>
        <p class="section-subtitle">
            Comprehensive identity system designed to maintain consistency
            across all brand touchpoints and communications.
        </p>
`,
  ];

  // Add each deliverable
  for (const imagePath of images) {
    const stem = path.basename(imagePath, ".png");
    const info = getDeliverableInfo(stem);
    const imgBase64 = getImageBase64(imagePath);

    const imgSrc = imgBase64 ? `data:image/png;base64,${imgBase64}` : imagePath;

    htmlParts.push(`
        <div class="deliverable">
            <div class="deliverable-image">
                <img src="${imgSrc}" alt="${info.title}" loading="lazy">
            </div>
            <div class="deliverable-content">
                <h3 class="deliverable-title">${info.title}</h3>
                <p class="deliverable-concept">${info.concept}</p>
                <p class="deliverable-purpose">${info.purpose}</p>
                <span class="deliverable-specs">${info.specs}</span>
            </div>
        </div>
`);
  }

  // Close HTML
  htmlParts.push(`
    </section>

    <footer class="footer">
        <p><strong>${brandName}</strong> Corporate Identity Program</p>
        <p>Generated on ${dateStr}</p>
        <p style="margin-top: 1rem; font-size: 0.8rem;">Powered by CIP Design Skill</p>
    </footer>
</body>
</html>
`);

  const htmlContent = htmlParts.join("");

  // Save HTML
  const resolvedOutputPath = outputPath
    ? path.resolve(outputPath)
    : path.join(
        resolvedImagesDir,
        `${brandName.toLowerCase().replace(/\s+/g, "-")}-cip-presentation.html`,
      );

  fs.writeFileSync(resolvedOutputPath, htmlContent, "utf-8");

  console.log(`✅ HTML presentation generated: ${resolvedOutputPath}`);
  return resolvedOutputPath;
}

function parseArgs(argv: string[]): {
  brand: string;
  industry: string;
  style?: string;
  images: string;
  output?: string;
} {
  const args = argv.slice(2);
  let brand = "";
  let industry = "technology";
  let style: string | undefined;
  let images = "";
  let output: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--brand" || arg === "-b") brand = args[++i];
    else if (arg === "--industry" || arg === "-i") industry = args[++i];
    else if (arg === "--style" || arg === "-s") style = args[++i];
    else if (arg === "--images") images = args[++i];
    else if (arg === "--output" || arg === "-o") output = args[++i];
  }

  if (!brand || !images) {
    console.error("Usage: npx tsx render-html.ts --brand <name> --images <dir> [options]");
    console.error("");
    console.error("Options:");
    console.error("  --brand, -b      Brand name (required)");
    console.error("  --industry, -i   Industry type (default: technology)");
    console.error("  --style, -s      Design style");
    console.error("  --images         Directory containing CIP mockup images (required)");
    console.error("  --output, -o     Output HTML file path");
    process.exit(1);
  }

  return { brand, industry, style, images, output };
}

function main(): void {
  const args = parseArgs(process.argv);

  generateHtml(args.brand, args.industry, args.images, args.output, args.style);
}

main();
