import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { compareSignals, resultPasses } from "../dist/compare.js";
import { extractSignals } from "../dist/extract.js";

const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "fixtures");

function read(name: string): string {
  return fs.readFileSync(path.join(fixtures, name), "utf8");
}

describe("compareSignals", () => {
  it("treats links-only as low severity and ok by default", () => {
    const result = compareSignals(
      extractSignals(read("full-ssr.html")),
      extractSignals(read("full-hydrated.html")),
    );
    assert.equal(result.ok, true);
    assert.deepEqual(result.onlyAfterJs.links, ["/stores/nearby"]);
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0]?.id, "links");
    assert.equal(result.findings[0]?.severity, "low");
    assert.equal(resultPasses(result), true);
    assert.equal(resultPasses(result, { strict: true }), false);
  });

  it("flags a client shell with high severity findings", () => {
    const result = compareSignals(
      extractSignals(read("shell-ssr.html")),
      extractSignals(read("shell-hydrated.html")),
    );
    assert.equal(result.ok, false);
    assert.deepEqual(result.onlyAfterJs.h1s, ["Shop categories"]);
    assert.equal(result.onlyAfterJs.mainText, true);
    assert.ok(result.findings.some((f) => f.id === "h1" && f.severity === "high"));
    assert.ok(
      result.findings.some((f) => f.id === "main_text" && f.severity === "high"),
    );
    assert.ok(result.findings.some((f) => f.id === "links" && f.severity === "low"));
  });

  it("flags a title that changes after paint as high", () => {
    const result = compareSignals(
      extractSignals(read("title-change-ssr.html")),
      extractSignals(read("title-change-hydrated.html")),
    );
    assert.equal(result.ok, false);
    assert.deepEqual(result.changedAfterPaint.title, {
      server: "Loading…",
      hydrated: "This Week's Deals",
    });
    assert.ok(result.findings.some((f) => f.id === "title" && f.severity === "high"));
  });

  it("passes when SSR and hydrated signals match", () => {
    const html = read("full-ssr.html");
    const result = compareSignals(extractSignals(html), extractSignals(html));
    assert.equal(result.ok, true);
    assert.deepEqual(result.findings, []);
    assert.deepEqual(result.onlyAfterJs.h1s, []);
    assert.deepEqual(result.onlyAfterJs.links, []);
    assert.equal(result.onlyAfterJs.mainText, false);
  });

  it("marks JSON-LD only after JS as medium", () => {
    const ssr = `<!doctype html><html><head><title>T</title></head><body><main><h1>T</h1><p>${"word ".repeat(30)}</p></main></body></html>`;
    const hydrated = `<!doctype html><html><head><title>T</title><script type="application/ld+json">{"@type":"Organization"}</script></head><body><main><h1>T</h1><p>${"word ".repeat(30)}</p></main></body></html>`;
    const result = compareSignals(extractSignals(ssr), extractSignals(hydrated));
    assert.equal(result.ok, false);
    assert.ok(
      result.findings.some(
        (f) => f.id === "json_ld" && f.severity === "medium" && f.summary === "Organization",
      ),
    );
  });
});
