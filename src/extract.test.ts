import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { extractSignals } from "./extract.js";

const fixtures = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../test/fixtures",
);

function read(name: string): string {
  return fs.readFileSync(path.join(fixtures, name), "utf8");
}

describe("extractSignals", () => {
  it("reads title, h1, links, and json-ld from a full SSR page", () => {
    const signals = extractSignals(read("full-ssr.html"));
    assert.equal(signals.title, "Trail Runner Pro");
    assert.deepEqual(signals.h1s, ["Trail Runner Pro"]);
    assert.equal(signals.canonical, "https://example.com/product/example");
    assert.ok(signals.mainWordCount > 20);
    assert.ok(signals.links.includes("/products"));
    assert.deepEqual(signals.jsonLdTypes, ["Product"]);
  });

  it("treats a client shell as thin SSR content", () => {
    const signals = extractSignals(read("shell-ssr.html"));
    assert.equal(signals.title, "Categories");
    assert.deepEqual(signals.h1s, []);
    assert.equal(signals.mainWordCount, 0);
    assert.deepEqual(signals.links, []);
  });

  it("finds the H1 in a finished streamed document, not the first chunk", () => {
    const firstChunk = extractSignals(read("streamed-first-chunk.html"));
    const full = extractSignals(read("streamed-full.html"));
    assert.deepEqual(firstChunk.h1s, []);
    assert.deepEqual(full.h1s, ["Trail Runner Pro"]);
    assert.ok(full.mainWordCount > firstChunk.mainWordCount);
  });

  it("ignores Next flight payload text for word counts", () => {
    const html = `<!doctype html><html><head><title>T</title></head><body>
      <main><h1>Hello</h1><p>Visible copy for crawlers and people alike.</p></main>
      <script>self.__next_f.push([1,"huge-flight-payload ${"word ".repeat(200)}"])</script>
    </body></html>`;
    const signals = extractSignals(html);
    assert.ok(signals.mainWordCount < 30);
    assert.ok(signals.mainText.includes("Visible copy"));
  });
});
