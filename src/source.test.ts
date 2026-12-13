import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { scanAppRouter } from "./source.js";

const appDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../test/fixtures/app-router",
);

describe("scanAppRouter", () => {
  it("reports client pages, dynamic layouts, and missing metadata", () => {
    const findings = scanAppRouter(appDir);
    const summary = findings.map((f) => `${f.kind}:${f.file}`).join(", ");

    assert.ok(
      findings.some((f) => f.kind === "client_page" && f.file === "categories/page.tsx"),
      `expected client_page, got ${summary}`,
    );
    assert.ok(
      findings.some((f) => f.kind === "dynamic_layout" && f.file === "layout.tsx"),
      `expected dynamic_layout, got ${summary}`,
    );
    assert.ok(
      findings.some((f) => f.kind === "missing_metadata" && f.file === "page.tsx"),
      `expected missing_metadata on home page, got ${summary}`,
    );
    assert.ok(
      !findings.some((f) => f.kind === "missing_metadata" && f.file.includes("about")),
      "about page exports metadata and should not be flagged",
    );
  });
});
