import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { compareSignals } from "../dist/compare.js";
import { extractSignals } from "../dist/extract.js";
import { formatRouteReport } from "../dist/report.js";
import { stripAnsi } from "../dist/style.js";

const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "fixtures");

function read(name: string): string {
  return fs.readFileSync(path.join(fixtures, name), "utf8");
}

describe("formatRouteReport", () => {
  it("prints diagnosis, OK line, severity, and hints for a client shell", () => {
    const text = formatRouteReport({
      url: "https://example.com/categories",
      result: compareSignals(
        extractSignals(read("shell-ssr.html")),
        extractSignals(read("shell-hydrated.html")),
      ),
    });
    assert.match(text, /^FAIL  https:\/\/example\.com\/categories/m);
    assert.match(text, /Thin SSR body \(0 → 21 words\)/);
    assert.match(text, /h1 changed after paint/);
    assert.match(text, /Findings/);
    assert.match(text, /\[high\]\s+h1\s+none → Shop categories/);
    assert.match(text, /\[high\]\s+main text\s+0 → 21 words/);
    assert.match(text, /\[low\]\s+links\s+\(2\)/);
    assert.match(text, /Render primary page copy in the SSR HTML/);
    assert.match(text, / {4}\/categories\/apparel/);
    assert.match(text, /Server-rendered/);
  });

  it("prints PASS without Findings when SSR and hydrated match", () => {
    const html = read("full-ssr.html");
    const text = formatRouteReport({
      url: "https://example.com/product/example",
      result: compareSignals(extractSignals(html), extractSignals(html)),
    });
    assert.match(text, /^PASS  https:\/\/example\.com\/product\/example/m);
    assert.match(text, /OK\s+title, h1, canonical, robots present in SSR/);
    assert.doesNotMatch(text, /Findings/);
    assert.match(text, /Server-rendered/);
    assert.match(text, /title\s+Trail Runner Pro/);
    assert.match(text, /json-ld\s+Product/);
  });

  it("prints PASS with low findings when only links differ", () => {
    const text = formatRouteReport({
      url: "https://example.com/product/example",
      result: compareSignals(
        extractSignals(read("full-ssr.html")),
        extractSignals(read("full-hydrated.html")),
      ),
    });
    assert.match(text, /^PASS  https:\/\/example\.com\/product\/example/m);
    assert.match(text, /\[low\]\s+links\s+\(1\)/);
    assert.match(text, / {4}\/stores\/nearby/);
  });

  it("prints FAIL for links-only when strict is set", () => {
    const text = formatRouteReport(
      {
        url: "https://example.com/product/example",
        result: compareSignals(
          extractSignals(read("full-ssr.html")),
          extractSignals(read("full-hydrated.html")),
        ),
      },
      { strict: true },
    );
    assert.match(text, /^FAIL  https:\/\/example\.com\/product\/example/m);
  });

  it("truncates long title values at 64 characters", () => {
    const long = "A".repeat(80);
    const html = `<!doctype html><html><head><title>${long}</title></head><body><main><h1>Hi</h1><p>${"word ".repeat(30)}</p></main></body></html>`;
    const text = formatRouteReport({
      url: "https://example.com/long",
      result: compareSignals(extractSignals(html), extractSignals(html)),
    });
    assert.match(text, /title\s+A{63}…/);
    assert.doesNotMatch(text, /A{65}/);
  });

  it("prints a framed card with severity markers when color is on", () => {
    const raw = formatRouteReport(
      {
        url: "https://example.com/categories",
        result: compareSignals(
          extractSignals(read("shell-ssr.html")),
          extractSignals(read("shell-hydrated.html")),
        ),
      },
      { color: true },
    );
    const text = stripAnsi(raw);
    assert.match(text, /^╭─+╮/m);
    assert.match(text, /^╰─+╯/m);
    assert.match(text, /✗\s+FAIL/);
    assert.match(text, /https:\/\/example\.com\/categories/);
    assert.match(text, /Thin SSR body \(0 → 21/);
    assert.match(text, /✓\s+title present in SSR/);
    assert.match(text, /Findings/);
    assert.match(text, /●\s+high\s+h1/);
    assert.match(text, /●\s+high\s+main text/);
    assert.match(text, /○\s+low\s+links/);
    assert.match(text, /Render primary page copy in the SSR HTML/);
    assert.match(text, /Server-rendered/);
  });

  it("prints a PASS card without Findings when color is on", () => {
    const html = read("full-ssr.html");
    const text = stripAnsi(
      formatRouteReport(
        {
          url: "https://example.com/product/example",
          result: compareSignals(extractSignals(html), extractSignals(html)),
        },
        { color: true },
      ),
    );
    assert.match(text, /^╭─+╮/m);
    assert.match(text, /✓\s+PASS/);
    assert.doesNotMatch(text, /Findings/);
    assert.match(text, /title, h1, canonical, robots present in SSR/);
  });
});
