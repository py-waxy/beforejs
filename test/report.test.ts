import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { compareSignals } from "../dist/compare.js";
import { extractSignals } from "../dist/extract.js";
import { formatRouteReport } from "../dist/report.js";

const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "fixtures");

function read(name: string): string {
  return fs.readFileSync(path.join(fixtures, name), "utf8");
}

describe("formatRouteReport", () => {
  it("prints server-rendered and only-after-JavaScript sections", () => {
    const report = {
      url: "https://example.com/categories",
      result: compareSignals(
        extractSignals(read("shell-ssr.html")),
        extractSignals(read("shell-hydrated.html")),
      ),
    };
    const text = formatRouteReport(report);
    assert.match(text, /https:\/\/example\.com\/categories/);
    assert.match(text, /Server-rendered/);
    assert.match(text, /Only after JavaScript/);
    assert.match(text, /Shop categories/);
    assert.match(text, /Changed after paint/);
  });
});
