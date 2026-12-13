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
    assert.match(result.stdout, /Server-rendered/);
    assert.match(result.stdout, /Only after JavaScript\n  none/);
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
    assert.match(result.stdout, /Shop categories/);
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
  });
});
