import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { compareSignals } from "../dist/compare.js";
import { extractSignals } from "../dist/extract.js";
import { formatRouteReport } from "../dist/report.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = path.join(root, "test/fixtures");

describe("README sample", () => {
  it("matches the shell fixture report exactly", () => {
    const report = formatRouteReport({
      url: "https://example.com/categories",
      result: compareSignals(
        extractSignals(
          fs.readFileSync(path.join(fixtures, "shell-ssr.html"), "utf8"),
        ),
        extractSignals(
          fs.readFileSync(path.join(fixtures, "shell-hydrated.html"), "utf8"),
        ),
      ),
    });
    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    assert.ok(
      readme.includes(report),
      "README sample must match formatRouteReport(shell fixtures)",
    );
  });
});
