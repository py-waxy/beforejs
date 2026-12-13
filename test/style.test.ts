import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { box, stripAnsi, visibleWidth } from "../dist/style.js";

describe("style helpers", () => {
  it("boxes content with rounded corners", () => {
    const text = box(["  hello", "  world"], 40);
    const lines = text.split("\n");
    assert.match(lines[0]!, /^╭─+╮$/);
    assert.match(lines[lines.length - 1]!, /^╰─+╯$/);
    assert.ok(lines.some((l) => l.includes("hello")));
    assert.equal(stripAnsi(lines[0]!).length, stripAnsi(lines[1]!).length);
  });

  it("visibleWidth ignores ANSI escapes", () => {
    assert.equal(visibleWidth("\u001b[31mFAIL\u001b[39m"), 4);
    assert.equal(stripAnsi("\u001b[31mFAIL\u001b[39m"), "FAIL");
  });
});
