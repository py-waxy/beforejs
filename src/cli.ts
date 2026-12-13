#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { compareSignals, resultPasses } from "./compare.js";
import { extractSignals } from "./extract.js";
import { fetchSsrHtml } from "./fetch-ssr.js";
import { fetchHydratedSignals, launchBrowser } from "./hydrate.js";
import { createProgress } from "./progress.js";
import {
  formatRouteReport,
  formatSourceFindings,
  reportsOk,
  type RouteReport,
} from "./report.js";
import { urlsFromSitemap } from "./sitemap.js";
import { scanAppRouter } from "./source.js";
import { useColor } from "./style.js";

type CliOptions = {
  json: boolean;
  strict: boolean;
  maxUrls: number;
  ssrFile: string | null;
  hydratedFile: string | null;
  sitemap: string | null;
  labelUrl: string | null;
  help: boolean;
  command: "audit" | "source" | "install" | "help";
  positional: string[];
};

function printHelp(): void {
  const text = `beforejs — reports server-rendered content, and what appears only after JavaScript runs.

Usage:
  beforejs <url> [--json] [--strict] [--max-urls N]
  beforejs --sitemap <sitemap-url> [--max-urls N] [--json] [--strict]
  beforejs <base-url> --sitemap <sitemap-url> [--max-urls N] [--json] [--strict]
  beforejs --ssr <file.html> --hydrated <file.html> [--url <label>] [--json] [--strict]
  beforejs source <app-dir> [--json]
  beforejs install

Options:
  --json          Print machine-readable JSON
  --strict        Fail on low-severity findings (extra links after JS)
  --max-urls N    Cap sitemap URLs (default 50)
  --ssr PATH      Compare saved SSR HTML (with --hydrated)
  --hydrated PATH Compare saved hydrated HTML (with --ssr)
  --url LABEL     Label for file-based compares
  --sitemap URL   Audit URLs listed in a sitemap
  -h, --help      Show this help

Exit codes:
  0  no high/medium findings (links-only is OK unless --strict)
  1  high/medium findings, or any finding with --strict
  2  usage or runtime error

Severity:
  high    title / h1 / canonical change, thin main text
  medium  JSON-LD only after JavaScript
  low     links only after JavaScript
`;
  process.stdout.write(text);
}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    json: false,
    strict: false,
    maxUrls: 50,
    ssrFile: null,
    hydratedFile: null,
    sitemap: null,
    labelUrl: null,
    help: false,
    command: "audit",
    positional: [],
  };

  const args = argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--json") opts.json = true;
    else if (arg === "--strict") opts.strict = true;
    else if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--max-urls") {
      const value = Number.parseInt(args[++i] ?? "", 10);
      if (!Number.isFinite(value) || value < 1) {
        throw new Error("--max-urls requires a positive integer");
      }
      opts.maxUrls = value;
    } else if (arg === "--ssr") opts.ssrFile = args[++i] ?? null;
    else if (arg === "--hydrated") opts.hydratedFile = args[++i] ?? null;
    else if (arg === "--sitemap") opts.sitemap = args[++i] ?? null;
    else if (arg === "--url") opts.labelUrl = args[++i] ?? null;
    else if (arg === "source" || arg === "install" || arg === "help") {
      opts.command = arg;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      opts.positional.push(arg);
    }
  }

  if (opts.help) opts.command = "help";
  return opts;
}

function readHtmlFile(filePath: string): string {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${filePath}`);
  }
  return fs.readFileSync(resolved, "utf8");
}

function reportFromHtml(
  url: string,
  ssrHtml: string,
  hydratedHtml: string,
): RouteReport {
  return {
    url,
    result: compareSignals(extractSignals(ssrHtml), extractSignals(hydratedHtml)),
  };
}

function rewriteSitemapUrls(urls: string[], baseUrl: string | undefined): string[] {
  if (!baseUrl) return urls;
  const base = new URL(baseUrl);
  return urls.map((entry) => {
    try {
      const u = new URL(entry);
      u.protocol = base.protocol;
      u.host = base.host;
      return u.toString();
    } catch {
      return entry;
    }
  });
}

function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname === "/" ? "" : u.pathname;
    const label = `${u.host}${path}`;
    return label.length > 48 ? `${label.slice(0, 47)}…` : label;
  } catch {
    return url.length > 48 ? `${url.slice(0, 47)}…` : url;
  }
}

async function auditUrls(
  urls: string[],
  options: { json: boolean; strict: boolean },
): Promise<number> {
  const pretty = !options.json && useColor(process.stdout);
  const progress = createProgress({
    enabled: !options.json && useColor(process.stderr),
  });
  const reports: RouteReport[] = [];
  let browser: Awaited<ReturnType<typeof launchBrowser>> | null = null;

  try {
    progress.update("Launching Chromium…");
    browser = await launchBrowser();

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i]!;
      const prefix =
        urls.length > 1 ? `[${i + 1}/${urls.length}] ` : "";
      const label = shortUrl(url);

      progress.update(`${prefix}Fetching SSR  ${label}`);
      const ssr = await fetchSsrHtml(url);
      if (ssr.status >= 400) {
        throw new Error(`SSR fetch failed: ${ssr.status} ${url}`);
      }

      progress.update(`${prefix}Painting      ${label}`);
      const hydrated = await fetchHydratedSignals(url, { browser });
      reports.push({
        url,
        result: compareSignals(extractSignals(ssr.html), hydrated.signals),
      });
    }

    progress.stop();
  } catch (err) {
    progress.fail();
    throw err;
  } finally {
    if (browser) await browser.close();
  }

  if (options.json) {
    process.stdout.write(`${JSON.stringify({ reports }, null, 2)}\n`);
  } else {
    process.stdout.write(
      `${reports
        .map((r) =>
          formatRouteReport(r, { strict: options.strict, color: pretty }),
        )
        .join("\n\n")}\n`,
    );
  }
  return reportsOk(reports, { strict: options.strict }) ? 0 : 1;
}

async function runInstall(): Promise<number> {
  const cliPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../node_modules/playwright/cli.js",
  );
  if (fs.existsSync(cliPath)) {
    const result = spawnSync(process.execPath, [cliPath, "install", "chromium"], {
      stdio: "inherit",
    });
    return result.status ?? 2;
  }
  const fallback = spawnSync("npx", ["--yes", "playwright", "install", "chromium"], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  return fallback.status ?? 2;
}

async function main(): Promise<number> {
  let opts: CliOptions;
  try {
    opts = parseArgs(process.argv);
  } catch (err) {
    process.stderr.write(`${(err as Error).message}\n`);
    return 2;
  }

  if (opts.command === "help") {
    printHelp();
    return 0;
  }

  if (opts.command === "install") {
    return runInstall();
  }

  if (opts.command === "source") {
    const appDir = opts.positional[0];
    if (!appDir) {
      process.stderr.write("Usage: beforejs source <app-dir>\n");
      return 2;
    }
    try {
      const findings = scanAppRouter(appDir);
      if (opts.json) {
        process.stdout.write(`${JSON.stringify({ findings }, null, 2)}\n`);
      } else {
        const color = useColor(process.stdout);
        process.stdout.write(
          `${formatSourceFindings(findings, { color })}\n`,
        );
      }
      return findings.length === 0 ? 0 : 1;
    } catch (err) {
      process.stderr.write(`${(err as Error).message}\n`);
      return 2;
    }
  }

  try {
    if (opts.ssrFile || opts.hydratedFile) {
      if (!opts.ssrFile || !opts.hydratedFile) {
        throw new Error("Both --ssr and --hydrated are required");
      }
      const url = opts.labelUrl ?? opts.positional[0] ?? "file://compare";
      const report = reportFromHtml(
        url,
        readHtmlFile(opts.ssrFile),
        readHtmlFile(opts.hydratedFile),
      );
      if (opts.json) {
        process.stdout.write(`${JSON.stringify({ reports: [report] }, null, 2)}\n`);
      } else {
        const color = useColor(process.stdout);
        process.stdout.write(
          `${formatRouteReport(report, { strict: opts.strict, color })}\n`,
        );
      }
      return resultPasses(report.result, { strict: opts.strict }) ? 0 : 1;
    }

    let urls: string[] = [];
    if (opts.sitemap) {
      urls = rewriteSitemapUrls(
        await urlsFromSitemap(opts.sitemap, { maxUrls: opts.maxUrls }),
        opts.positional[0],
      );
    } else if (opts.positional[0]) {
      urls = [opts.positional[0]];
    } else {
      printHelp();
      return 2;
    }

    return await auditUrls(urls, { json: opts.json, strict: opts.strict });
  } catch (err) {
    process.stderr.write(`${(err as Error).message}\n`);
    return 2;
  }
}

const code = await main();
process.exit(code);
