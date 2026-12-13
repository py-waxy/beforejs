import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = path.join(root, "dist/cli.js");
const fixtures = path.join(root, "test/fixtures");

function run(args: string[]) {
  return spawnSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
    cwd: root,
  });
}

describe("cli file compare", () => {
  it("exits 0 when SSR and hydrated HTML match", () => {
    const result = run([
      "--ssr",
      path.join(fixtures, "full-ssr.html"),
      "--hydrated",
      path.join(fixtures, "full-ssr.html"),
      "--url",
      "https://example.com/product/example",
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^PASS  https:\/\/example\.com\/product\/example/m);
    assert.match(result.stdout, /Server-rendered/);
    assert.doesNotMatch(result.stdout, /Findings/);
  });

  it("exits 1 for a client shell", () => {
    const result = run([
      "--ssr",
      path.join(fixtures, "shell-ssr.html"),
      "--hydrated",
      path.join(fixtures, "shell-hydrated.html"),
      "--url",
      "https://example.com/categories",
    ]);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout, /^FAIL  https:\/\/example\.com\/categories/m);
    assert.match(result.stdout, /Thin SSR body/);
    assert.match(result.stdout, /\[high\]/);
    assert.match(result.stdout, /Shop categories/);
  });

  it("exits 0 for links-only without --strict", () => {
    const result = run([
      "--ssr",
      path.join(fixtures, "full-ssr.html"),
      "--hydrated",
      path.join(fixtures, "full-hydrated.html"),
      "--url",
      "https://example.com/product/example",
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^PASS  /m);
    assert.match(result.stdout, /\[low\]\s+links/);
  });

  it("exits 1 for links-only with --strict", () => {
    const result = run([
      "--ssr",
      path.join(fixtures, "full-ssr.html"),
      "--hydrated",
      path.join(fixtures, "full-hydrated.html"),
      "--url",
      "https://example.com/product/example",
      "--strict",
    ]);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout, /^FAIL  /m);
  });

  it("prints JSON when --json is set", () => {
    const result = run([
      "--ssr",
      path.join(fixtures, "shell-ssr.html"),
      "--hydrated",
      path.join(fixtures, "shell-hydrated.html"),
      "--json",
    ]);
    assert.equal(result.status, 1, result.stderr);
    const parsed = JSON.parse(result.stdout);
    assert.equal(parsed.reports.length, 1);
    assert.equal(parsed.reports[0].result.ok, false);
    assert.ok(Array.isArray(parsed.reports[0].result.findings));
    assert.ok(parsed.reports[0].result.findings.length > 0);
  });
});
