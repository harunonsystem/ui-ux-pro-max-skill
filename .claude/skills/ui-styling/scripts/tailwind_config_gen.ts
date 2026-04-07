#!/usr/bin/env npx tsx
/**
 * Tailwind CSS Configuration Generator
 *
 * Generate tailwind.config.js/ts with custom theme configuration.
 * Supports colors, fonts, spacing, breakpoints, and plugin recommendations.
 */

import * as fs from "fs";
import * as path from "path";

interface ThemeExtend {
  colors?: Record<string, string | Record<string, string>>;
  fontFamily?: Record<string, string[]>;
  spacing?: Record<string, string>;
  screens?: Record<string, string>;
  [key: string]: unknown;
}

interface TailwindConfig {
  darkMode: string[];
  content: string[];
  theme: {
    extend: ThemeExtend;
  };
  plugins: string[];
}

type Result = [boolean, string];

class TailwindConfigGenerator {
  private typescript: boolean;
  private framework: string;
  private outputPath: string;
  private config: TailwindConfig;

  constructor(typescript: boolean = true, framework: string = "react", outputPath?: string) {
    this.typescript = typescript;
    this.framework = framework;
    this.outputPath = outputPath || this.defaultOutputPath();
    this.config = this.baseConfig();
  }

  private defaultOutputPath(): string {
    const ext = this.typescript ? "ts" : "js";
    return path.join(process.cwd(), `tailwind.config.${ext}`);
  }

  private baseConfig(): TailwindConfig {
    return {
      darkMode: ["class"],
      content: this.defaultContentPaths(),
      theme: {
        extend: {},
      },
      plugins: [],
    };
  }

  private defaultContentPaths(): string[] {
    const paths: Record<string, string[]> = {
      react: ["./src/**/*.{js,jsx,ts,tsx}", "./index.html"],
      vue: ["./src/**/*.{vue,js,ts,jsx,tsx}", "./index.html"],
      svelte: ["./src/**/*.{svelte,js,ts}", "./src/app.html"],
      nextjs: [
        "./app/**/*.{js,ts,jsx,tsx}",
        "./pages/**/*.{js,ts,jsx,tsx}",
        "./components/**/*.{js,ts,jsx,tsx}",
      ],
    };
    return paths[this.framework] || paths["react"];
  }

  addColors(colors: Record<string, string>): void {
    if (!this.config.theme.extend.colors) {
      this.config.theme.extend.colors = {};
    }
    Object.assign(this.config.theme.extend.colors, colors);
  }

  addColorPalette(name: string, _baseColor: string): void {
    if (!this.config.theme.extend.colors) {
      this.config.theme.extend.colors = {};
    }
    this.config.theme.extend.colors[name] = {
      "50": `var(--color-${name}-50)`,
      "100": `var(--color-${name}-100)`,
      "200": `var(--color-${name}-200)`,
      "300": `var(--color-${name}-300)`,
      "400": `var(--color-${name}-400)`,
      "500": `var(--color-${name}-500)`,
      "600": `var(--color-${name}-600)`,
      "700": `var(--color-${name}-700)`,
      "800": `var(--color-${name}-800)`,
      "900": `var(--color-${name}-900)`,
      "950": `var(--color-${name}-950)`,
    };
  }

  addFonts(fonts: Record<string, string[]>): void {
    if (!this.config.theme.extend.fontFamily) {
      this.config.theme.extend.fontFamily = {};
    }
    Object.assign(this.config.theme.extend.fontFamily, fonts);
  }

  addSpacing(spacing: Record<string, string>): void {
    if (!this.config.theme.extend.spacing) {
      this.config.theme.extend.spacing = {};
    }
    Object.assign(this.config.theme.extend.spacing, spacing);
  }

  addBreakpoints(breakpoints: Record<string, string>): void {
    if (!this.config.theme.extend.screens) {
      this.config.theme.extend.screens = {};
    }
    Object.assign(this.config.theme.extend.screens, breakpoints);
  }

  addPlugins(plugins: string[]): void {
    for (const plugin of plugins) {
      if (!this.config.plugins.includes(plugin)) {
        this.config.plugins.push(plugin);
      }
    }
  }

  recommendPlugins(): string[] {
    const recommendations: string[] = [];
    recommendations.push("tailwindcss-animate");
    if (this.framework === "nextjs") {
      recommendations.push("@tailwindcss/typography");
    }
    return recommendations;
  }

  generateConfigString(): string {
    if (this.typescript) {
      return this.generateTypescript();
    }
    return this.generateJavascript();
  }

  private generateTypescript(): string {
    const pluginsStr = this.formatPlugins();
    const configObj = { ...this.config };
    delete (configObj as Record<string, unknown>).plugins;
    const configJson = JSON.stringify(configObj, null, 2);

    return `import type { Config } from 'tailwindcss'

const config: Config = {
${this.indentJson(configJson, 1)}
  plugins: [${pluginsStr}],
}

export default config
`;
  }

  private generateJavascript(): string {
    const pluginsStr = this.formatPlugins();
    const configObj = { ...this.config };
    delete (configObj as Record<string, unknown>).plugins;
    const configJson = JSON.stringify(configObj, null, 2);

    return `/** @type {import('tailwindcss').Config} */
module.exports = {
${this.indentJson(configJson, 1)}
  plugins: [${pluginsStr}],
}
`;
  }

  private formatPlugins(): string {
    if (this.config.plugins.length === 0) {
      return "";
    }
    const pluginRequires = this.config.plugins.map((plugin) => `require('${plugin}')`);
    return pluginRequires.join(", ");
  }

  private indentJson(jsonStr: string, level: number): string {
    const indent = "  ".repeat(level);
    const lines = jsonStr.split("\n");
    // Skip first and last lines (braces)
    const indented = lines.slice(1, -1).map((line) => indent + line);
    return indented.join("\n");
  }

  writeConfig(): Result {
    try {
      const configContent = this.generateConfigString();
      fs.writeFileSync(this.outputPath, configContent, "utf-8");
      return [true, `Configuration written to ${this.outputPath}`];
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      return [false, `Failed to write config: ${msg}`];
    }
  }

  validateConfig(): Result {
    if (!this.config.content.length) {
      return [false, "No content paths specified"];
    }
    if (Object.keys(this.config.theme.extend).length === 0) {
      return [true, "Warning: No theme extensions defined"];
    }
    return [true, "Configuration valid"];
  }
}

function parseKeyValue(specs: string[], label: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const spec of specs) {
    const idx = spec.indexOf(":");
    if (idx === -1) {
      process.stderr.write(`Invalid ${label} spec: ${spec}\n`);
      process.exit(1);
    }
    const name = spec.substring(0, idx);
    const value = spec.substring(idx + 1);
    result[name] = value;
  }
  return result;
}

function parseArgs(argv: string[]): {
  framework: string;
  js: boolean;
  output?: string;
  colors?: string[];
  fonts?: string[];
  spacing?: string[];
  breakpoints?: string[];
  plugins: boolean;
  validateOnly: boolean;
} {
  const args: ReturnType<typeof parseArgs> = {
    framework: "react",
    js: false,
    output: undefined,
    colors: undefined,
    fonts: undefined,
    spacing: undefined,
    breakpoints: undefined,
    plugins: false,
    validateOnly: false,
  };

  let i = 0;
  while (i < argv.length) {
    const arg = argv[i];
    switch (arg) {
      case "--framework":
        i++;
        args.framework = argv[i];
        if (!["react", "vue", "svelte", "nextjs"].includes(args.framework)) {
          process.stderr.write(
            `Invalid framework: ${args.framework}. Choose from: react, vue, svelte, nextjs\n`,
          );
          process.exit(1);
        }
        break;
      case "--js":
        args.js = true;
        break;
      case "--output":
        i++;
        args.output = argv[i];
        break;
      case "--colors": {
        args.colors = [];
        i++;
        while (i < argv.length && !argv[i].startsWith("--")) {
          args.colors.push(argv[i]);
          i++;
        }
        continue;
      }
      case "--fonts": {
        args.fonts = [];
        i++;
        while (i < argv.length && !argv[i].startsWith("--")) {
          args.fonts.push(argv[i]);
          i++;
        }
        continue;
      }
      case "--spacing": {
        args.spacing = [];
        i++;
        while (i < argv.length && !argv[i].startsWith("--")) {
          args.spacing.push(argv[i]);
          i++;
        }
        continue;
      }
      case "--breakpoints": {
        args.breakpoints = [];
        i++;
        while (i < argv.length && !argv[i].startsWith("--")) {
          args.breakpoints.push(argv[i]);
          i++;
        }
        continue;
      }
      case "--plugins":
        args.plugins = true;
        break;
      case "--validate-only":
        args.validateOnly = true;
        break;
      case "--help":
      case "-h":
        console.log(`Usage: npx tsx tailwind_config_gen.ts [options]

Generate Tailwind CSS configuration

Options:
  --framework {react,vue,svelte,nextjs}  Target framework (default: react)
  --js                                   Generate JavaScript config instead of TypeScript
  --output PATH                          Output file path
  --colors NAME:VALUE [...]              Custom colors (e.g., brand:#3b82f6)
  --fonts TYPE:FAMILY [...]              Custom fonts (e.g., sans:'Inter,system-ui')
  --spacing NAME:VALUE [...]             Custom spacing (e.g., navbar:4rem)
  --breakpoints NAME:WIDTH [...]         Custom breakpoints (e.g., 3xl:1920px)
  --plugins                              Add recommended plugins
  --validate-only                        Validate config without writing file

Examples:
  # Generate TypeScript config for Next.js
  npx tsx tailwind_config_gen.ts --framework nextjs

  # Generate JavaScript config with custom colors
  npx tsx tailwind_config_gen.ts --js --colors brand:#3b82f6 accent:#8b5cf6

  # Add custom fonts
  npx tsx tailwind_config_gen.ts --fonts display:"Playfair Display,serif"

  # Add custom spacing and breakpoints
  npx tsx tailwind_config_gen.ts --spacing navbar:4rem --breakpoints 3xl:1920px

  # Add recommended plugins
  npx tsx tailwind_config_gen.ts --plugins`);
        process.exit(0);
        break;
      default:
        process.stderr.write(`Unknown argument: ${arg}\n`);
        process.exit(1);
    }
    i++;
  }
  return args;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));

  const generator = new TailwindConfigGenerator(!args.js, args.framework, args.output);

  // Add custom colors
  if (args.colors && args.colors.length > 0) {
    const colors = parseKeyValue(args.colors, "color");
    generator.addColors(colors);
  }

  // Add custom fonts
  if (args.fonts && args.fonts.length > 0) {
    const fonts: Record<string, string[]> = {};
    for (const fontSpec of args.fonts) {
      const idx = fontSpec.indexOf(":");
      if (idx === -1) {
        process.stderr.write(`Invalid font spec: ${fontSpec}\n`);
        process.exit(1);
      }
      const fontType = fontSpec.substring(0, idx);
      const family = fontSpec.substring(idx + 1);
      fonts[fontType] = family.split(",").map((f) => f.trim().replace(/^['"]|['"]$/g, ""));
    }
    generator.addFonts(fonts);
  }

  // Add custom spacing
  if (args.spacing && args.spacing.length > 0) {
    const spacing = parseKeyValue(args.spacing, "spacing");
    generator.addSpacing(spacing);
  }

  // Add custom breakpoints
  if (args.breakpoints && args.breakpoints.length > 0) {
    const breakpoints = parseKeyValue(args.breakpoints, "breakpoint");
    generator.addBreakpoints(breakpoints);
  }

  // Add recommended plugins
  if (args.plugins) {
    const recommended = generator.recommendPlugins();
    generator.addPlugins(recommended);
    console.log(`Added recommended plugins: ${recommended.join(", ")}`);
    console.log("\nInstall with:");
    console.log(`  npm install -D ${recommended.join(" ")}`);
  }

  // Validate
  const [valid, message] = generator.validateConfig();
  if (!valid) {
    process.stderr.write(`Validation failed: ${message}\n`);
    process.exit(1);
  }

  if (message.startsWith("Warning")) {
    console.log(message);
  }

  // Validate only mode
  if (args.validateOnly) {
    console.log("Configuration valid");
    console.log("\nGenerated config:");
    console.log(generator.generateConfigString());
    process.exit(0);
  }

  // Write config
  const [success, writeMessage] = generator.writeConfig();
  console.log(writeMessage);
  process.exit(success ? 0 : 1);
}

main();
