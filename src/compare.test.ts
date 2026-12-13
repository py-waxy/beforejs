import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { compareSignals } from "./compare.js";
import { extractSignals } from "./extract.js";

const fixtures = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../test/fixtures",
);

function read(name: string): string {
  return fs.readFileSync(path.join(fixtures, name), "utf8");
}

describe("compareSignals", () => {
  it("flags links that appear only after JavaScript", () => {
    const result = compareSignals(
      extractSignals(read("full-ssr.html")),
      extractSignals(read("full-hydrated.html")),
    );
    assert.equal(result.ok, false);
    assert.deepEqual(result.onlyAfterJs.links, ["/stores/nearby"]);
    assert.equal(result.changedAfterPaint.title, null);
  });

  it("flags a client shell whose H1 appears only after hydration", () => {
    const result = compareSignals(
      extractSignals(read("shell-ssr.html")),
      extractSignals(read("shell-hydrated.html")),
    );
    assert.equal(result.ok, false);
    assert.deepEqual(result.onlyAfterJs.h1s, ["Shop categories"]);
    assert.equal(result.onlyAfterJs.mainText, true);
    assert.ok(result.onlyAfterJs.links.includes("/categories/electronics"));
  });

  it("flags a title that changes after paint", () => {
    const result = compareSignals(
      extractSignals(read("title-change-ssr.html")),
      extractSignals(read("title-change-hydrated.html")),
    );
    assert.equal(result.ok, false);
    assert.deepEqual(result.changedAfterPaint.title, {
      server: "Loading…",
      hydrated: "This Week's Deals",
    });
  });

  it("passes when SSR and hydrated signals match", () => {
    const html = read("full-ssr.html");
    const result = compareSignals(extractSignals(html), extractSignals(html));
    assert.equal(result.ok, true);
    assert.deepEqual(result.onlyAfterJs.h1s, []);
    assert.deepEqual(result.onlyAfterJs.links, []);
    assert.equal(result.onlyAfterJs.mainText, false);
  });
});
