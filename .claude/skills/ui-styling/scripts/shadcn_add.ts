#!/usr/bin/env npx tsx
/**
 * shadcn/ui Component Installer
 *
 * Add shadcn/ui components to project with automatic dependency handling.
 * Wraps shadcn CLI for programmatic component installation.
 */

import * as fs from "fs";
import * as path from "path";
import { execSync } from "child_process";

type Result = [boolean, string];

class ShadcnInstaller {
  private projectRoot: string;
  private dryRun: boolean;
  private componentsJson: string;

  constructor(projectRoot?: string, dryRun: boolean = false) {
    this.projectRoot = projectRoot || process.cwd();
    this.dryRun = dryRun;
    this.componentsJson = path.join(this.projectRoot, "components.json");
  }

  checkShadcnConfig(): boolean {
    return fs.existsSync(this.componentsJson);
  }

  getInstalledComponents(): string[] {
    if (!this.checkShadcnConfig()) {
      return [];
    }

    try {
      const raw = fs.readFileSync(this.componentsJson, "utf-8");
      const config = JSON.parse(raw) as {
        aliases?: { components?: string };
      };

      const componentsAlias = config.aliases?.components ?? "components";
      const componentsDir = path.join(this.projectRoot, componentsAlias.replace("@/", ""));
      const uiDir = path.join(componentsDir, "ui");

      if (!fs.existsSync(uiDir)) {
        return [];
      }

      return fs
        .readdirSync(uiDir)
        .filter((f) => {
          const fullPath = path.join(uiDir, f);
          return fs.statSync(fullPath).isFile() && f.endsWith(".tsx");
        })
        .map((f) => path.basename(f, ".tsx"));
    } catch {
      return [];
    }
  }

  addComponents(components: string[], overwrite: boolean = false): Result {
    if (components.length === 0) {
      return [false, "No components specified"];
    }

    if (!this.checkShadcnConfig()) {
      return [false, "shadcn not initialized. Run 'npx shadcn@latest init' first"];
    }

    // Check which components already exist
    const installed = this.getInstalledComponents();
    const alreadyInstalled = components.filter((c) => installed.includes(c));

    if (alreadyInstalled.length > 0 && !overwrite) {
      return [
        false,
        `Components already installed: ${alreadyInstalled.join(", ")}. ` +
          "Use --overwrite to reinstall",
      ];
    }

    // Build command
    const cmd = ["npx", "shadcn@latest", "add", ...components];

    if (overwrite) {
      cmd.push("--overwrite");
    }

    if (this.dryRun) {
      return [true, `Would run: ${cmd.join(" ")}`];
    }

    // Execute command
    try {
      const stdout = execSync(cmd.join(" "), {
        cwd: this.projectRoot,
        encoding: "utf-8",
        stdio: ["pipe", "pipe", "pipe"],
      });

      let successMsg = `Successfully added components: ${components.join(", ")}`;
      if (stdout) {
        successMsg += `\n\nOutput:\n${stdout}`;
      }

      return [true, successMsg];
    } catch (e: unknown) {
      if (e && typeof e === "object" && "stderr" in e) {
        const err = e as { stderr?: string; stdout?: string; message?: string };
        const errorDetail = err.stderr || err.stdout || err.message || String(e);
        return [false, `Failed to add components: ${errorDetail}`];
      }
      if (e instanceof Error && e.message.includes("ENOENT")) {
        return [false, "npx not found. Ensure Node.js is installed"];
      }
      return [false, `Failed to add components: ${e instanceof Error ? e.message : String(e)}`];
    }
  }

  addAllComponents(overwrite: boolean = false): Result {
    if (!this.checkShadcnConfig()) {
      return [false, "shadcn not initialized. Run 'npx shadcn@latest init' first"];
    }

    const cmd = ["npx", "shadcn@latest", "add", "--all"];

    if (overwrite) {
      cmd.push("--overwrite");
    }

    if (this.dryRun) {
      return [true, `Would run: ${cmd.join(" ")}`];
    }

    try {
      const stdout = execSync(cmd.join(" "), {
        cwd: this.projectRoot,
        encoding: "utf-8",
        stdio: ["pipe", "pipe", "pipe"],
      });

      let successMsg = "Successfully added all components";
      if (stdout) {
        successMsg += `\n\nOutput:\n${stdout}`;
      }

      return [true, successMsg];
    } catch (e: unknown) {
      if (e && typeof e === "object" && "stderr" in e) {
        const err = e as { stderr?: string; stdout?: string; message?: string };
        const errorDetail = err.stderr || err.stdout || err.message || String(e);
        return [false, `Failed to add all components: ${errorDetail}`];
      }
      if (e instanceof Error && e.message.includes("ENOENT")) {
        return [false, "npx not found. Ensure Node.js is installed"];
      }
      return [false, `Failed to add all components: ${e instanceof Error ? e.message : String(e)}`];
    }
  }

  listInstalled(): Result {
    if (!this.checkShadcnConfig()) {
      return [false, "shadcn not initialized"];
    }

    const installed = this.getInstalledComponents();

    if (installed.length === 0) {
      return [true, "No components installed"];
    }

    const list = [...installed]
      .sort()
      .map((c) => `  - ${c}`)
      .join("\n");
    return [true, `Installed components:\n${list}`];
  }
}

function parseArgs(argv: string[]): {
  components: string[];
  all: boolean;
  overwrite: boolean;
  dryRun: boolean;
  list: boolean;
  projectRoot?: string;
} {
  const args: ReturnType<typeof parseArgs> = {
    components: [],
    all: false,
    overwrite: false,
    dryRun: false,
    list: false,
    projectRoot: undefined,
  };

  let i = 0;
  while (i < argv.length) {
    const arg = argv[i];
    switch (arg) {
      case "--all":
        args.all = true;
        break;
      case "--overwrite":
        args.overwrite = true;
        break;
      case "--dry-run":
        args.dryRun = true;
        break;
      case "--list":
        args.list = true;
        break;
      case "--project-root":
        i++;
        args.projectRoot = argv[i];
        break;
      case "--help":
      case "-h":
        console.log(`Usage: npx tsx shadcn_add.ts [components...] [options]

Add shadcn/ui components to your project

Positional arguments:
  components            Component names to add (e.g., button, card, dialog)

Options:
  --all                 Add all available components
  --overwrite           Overwrite existing components
  --dry-run             Show what would be done without executing
  --list                List installed components
  --project-root PATH   Project root directory (default: current directory)

Examples:
  # Add single component
  npx tsx shadcn_add.ts button

  # Add multiple components
  npx tsx shadcn_add.ts button card dialog

  # Add all components
  npx tsx shadcn_add.ts --all

  # Overwrite existing components
  npx tsx shadcn_add.ts button --overwrite

  # Dry run (show what would be done)
  npx tsx shadcn_add.ts button card --dry-run

  # List installed components
  npx tsx shadcn_add.ts --list`);
        process.exit(0);
        break;
      default:
        if (arg.startsWith("--")) {
          process.stderr.write(`Unknown argument: ${arg}\n`);
          process.exit(1);
        }
        // Positional argument = component name
        args.components.push(arg);
        break;
    }
    i++;
  }
  return args;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));

  const installer = new ShadcnInstaller(args.projectRoot, args.dryRun);

  // Handle list command
  if (args.list) {
    const [success, message] = installer.listInstalled();
    console.log(message);
    process.exit(success ? 0 : 1);
  }

  // Handle add all command
  if (args.all) {
    const [success, message] = installer.addAllComponents(args.overwrite);
    console.log(message);
    process.exit(success ? 0 : 1);
  }

  // Handle add specific components
  if (args.components.length === 0) {
    process.stderr.write("No components specified. Use --help for usage information.\n");
    process.exit(1);
  }

  const [success, message] = installer.addComponents(args.components, args.overwrite);

  console.log(message);
  process.exit(success ? 0 : 1);
}

main();
