import type { CompareResult, Finding, FindingSeverity } from "./compare.js";
import type { PageSignals } from "./extract.js";
import { box, style } from "./style.js";

export type RouteReport = {
  url: string;
  result: CompareResult;
};

export type SourceFinding = {
  file: string;
  kind: "client_page" | "dynamic_layout" | "missing_metadata";
  detail: string;
};

export type FormatOptions = {
  strict?: boolean;
  color?: boolean;
};

const LABEL_WIDTH = 12;
const TRUNCATE_AT = 64;
const MAX_LINKS_SHOWN = 8;

function padLabel(label: string): string {
  return label.padEnd(LABEL_WIDTH);
}

function truncate(value: string, max = TRUNCATE_AT): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

function findingLabel(id: Finding["id"]): string {
  switch (id) {
    case "main_text":
      return "main text";
    case "json_ld":
      return "json-ld";
    default:
      return id;
  }
}

export function formatDiagnosis(findings: Finding[]): string | null {
  const actionable = findings.filter(
    (f) => f.severity === "high" || f.severity === "medium",
  );
  if (actionable.length === 0) return null;

  const parts: string[] = [];
  for (const f of actionable) {
    if (f.id === "main_text") {
      parts.push(`Thin SSR body (${f.summary})`);
    } else if (f.id === "json_ld") {
      parts.push(`${f.summary} schema missing from SSR`);
    } else if (f.id === "title" || f.id === "h1" || f.id === "canonical") {
      parts.push(`${findingLabel(f.id)} changed after paint (${f.summary})`);
    } else {
      parts.push(f.summary);
    }
  }
  return parts.join("; ") + ".";
}

/** Signals that are present in SSR and unchanged (without the "OK" prefix). */
export function okSignals(result: CompareResult): string[] {
  const ok: string[] = [];
  const { server, changedAfterPaint, findings } = result;
  const findingIds = new Set(findings.map((f) => f.id));

  if (server.title && !changedAfterPaint.title && !findingIds.has("title")) {
    ok.push("title");
  }
  if (
    server.h1s.length > 0 &&
    !changedAfterPaint.h1 &&
    !findingIds.has("h1")
  ) {
    ok.push("h1");
  }
  if (
    server.canonical &&
    !changedAfterPaint.canonical &&
    !findingIds.has("canonical")
  ) {
    ok.push("canonical");
  }
  if (server.robots) {
    ok.push("robots");
  }
  return ok;
}

export function formatOkLine(result: CompareResult): string | null {
  const ok = okSignals(result);
  if (ok.length === 0) return null;
  return `OK    ${ok.join(", ")} present in SSR`;
}

function isFailing(result: CompareResult, strict?: boolean): boolean {
  return strict ? result.findings.length > 0 : !result.ok;
}

function formatLinkList(links: string[], indent = "    "): string[] {
  const lines: string[] = [];
  const shown = links.slice(0, MAX_LINKS_SHOWN);
  for (const link of shown) {
    lines.push(`${indent}${link}`);
  }
  const remaining = links.length - shown.length;
  if (remaining > 0) {
    lines.push(`${indent}… +${remaining} more`);
  }
  return lines;
}

function serverRows(server: PageSignals): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [
    { label: "title", value: truncate(server.title ?? "none") },
    {
      label: "h1",
      value: truncate(server.h1s.length ? server.h1s.join(", ") : "none"),
    },
  ];
  if (server.canonical) {
    rows.push({ label: "canonical", value: truncate(server.canonical) });
  }
  if (server.robots) {
    rows.push({ label: "robots", value: server.robots });
  }
  rows.push({ label: "main text", value: `${server.mainWordCount} words` });
  rows.push({ label: "links", value: String(server.links.length) });
  if (server.jsonLdTypes.length) {
    rows.push({ label: "json-ld", value: server.jsonLdTypes.join(", ") });
  }
  return rows;
}

function formatServerBlockPlain(server: PageSignals): string[] {
  const lines = ["Server-rendered"];
  for (const row of serverRows(server)) {
    lines.push(`  ${padLabel(row.label)}${row.value}`);
  }
  return lines;
}

function formatFindingsPlain(findings: Finding[]): string[] {
  if (findings.length === 0) return [];
  const lines: string[] = ["Findings"];
  for (const f of findings) {
    const severity = `[${f.severity}]`.padEnd(8);
    lines.push(`  ${severity} ${padLabel(findingLabel(f.id))}${f.summary}`);
    lines.push(`           ${f.hint}`);
    if (f.links?.length) {
      lines.push(...formatLinkList(f.links));
    }
  }
  return lines;
}

function severityStyle(severity: FindingSeverity): (s: string) => string {
  switch (severity) {
    case "high":
      return style.high;
    case "medium":
      return style.medium;
    case "low":
      return style.low;
  }
}

function wrapText(text: string, width: number): string[] {
  if (width < 8) return [text];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > width && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function formatPretty(report: RouteReport, failing: boolean): string {
  const { result } = report;
  const verdict = failing ? "FAIL" : "PASS";
  const icon = failing ? style.fail("✗") : style.pass("✓");
  const verdictChip = failing
    ? style.fail(style.bold(verdict))
    : style.pass(style.bold(verdict));

  const lines: string[] = [];
  lines.push(`  ${icon}  ${verdictChip}   ${style.url(report.url)}`);

  if (failing) {
    const diagnosis = formatDiagnosis(result.findings);
    if (diagnosis) {
      lines.push("");
      for (const part of wrapText(diagnosis, 72)) {
        lines.push(`  ${part}`);
      }
    }
  }

  const ok = okSignals(result);
  if (ok.length > 0) {
    lines.push("");
    lines.push(
      `  ${style.ok("✓")}  ${style.dim(`${ok.join(", ")} present in SSR`)}`,
    );
  }

  if (result.findings.length > 0) {
    lines.push("");
    lines.push(`  ${style.bold("Findings")}`);
    for (const f of result.findings) {
      const paint = severityStyle(f.severity);
      const bullet = f.severity === "low" ? "○" : "●";
      const sev = paint(f.severity.padEnd(6));
      const label = padLabel(findingLabel(f.id));
      lines.push(`    ${paint(bullet)} ${sev} ${label}${f.summary}`);
      for (const hintLine of wrapText(f.hint, 60)) {
        lines.push(`              ${style.dim(hintLine)}`);
      }
      if (f.links?.length) {
        for (const link of formatLinkList(f.links, "      ")) {
          lines.push(style.dim(link));
        }
      }
    }
  }

  lines.push("");
  lines.push(`  ${style.bold("Server-rendered")}`);
  for (const row of serverRows(result.server)) {
    lines.push(
      `    ${style.dim(padLabel(row.label))}${row.value}`,
    );
  }

  // Leading space inside box for breathing room
  return box(lines.map((l) => (l.length ? l : " ")));
}

function formatPlain(report: RouteReport, failing: boolean): string {
  const { result } = report;
  const verdict = failing ? "FAIL" : "PASS";
  const blocks: string[] = [`${verdict}  ${report.url}`];

  if (failing) {
    const diagnosis = formatDiagnosis(result.findings);
    if (diagnosis) blocks.push(diagnosis);
  }

  const okLine = formatOkLine(result);
  if (okLine) {
    blocks.push("");
    blocks.push(okLine);
  }

  if (result.findings.length > 0) {
    blocks.push("");
    blocks.push(...formatFindingsPlain(result.findings));
  }

  blocks.push("");
  blocks.push(...formatServerBlockPlain(result.server));
  return blocks.join("\n");
}

export function formatRouteReport(
  report: RouteReport,
  options: FormatOptions = {},
): string {
  const failing = isFailing(report.result, options.strict);
  if (options.color) {
    return formatPretty(report, failing);
  }
  return formatPlain(report, failing);
}

export function formatSourceFindings(
  findings: SourceFinding[],
  options: FormatOptions = {},
): string {
  if (!options.color) {
    if (findings.length === 0) {
      return "PASS  App Router scan\n\nNo issues found.";
    }
    const lines = ["FAIL  App Router scan", "", "Findings"];
    for (const f of findings) {
      lines.push(`  ${f.kind}`);
      lines.push(`    ${f.file}`);
      lines.push(`    ${f.detail}`);
    }
    return lines.join("\n");
  }

  if (findings.length === 0) {
    return box([
      `  ${style.pass("✓")}  ${style.pass(style.bold("PASS"))}   App Router scan`,
      " ",
      `  ${style.dim("No issues found.")}`,
    ]);
  }

  const lines: string[] = [
    `  ${style.fail("✗")}  ${style.fail(style.bold("FAIL"))}   App Router scan`,
    " ",
    `  ${style.bold("Findings")}`,
  ];
  for (const f of findings) {
    lines.push(`    ${style.high("●")} ${f.kind}`);
    lines.push(`      ${style.dim(f.file)}`);
    for (const part of wrapText(f.detail, 64)) {
      lines.push(`      ${style.dim(part)}`);
    }
  }
  return box(lines);
}

export function reportsOk(
  reports: RouteReport[],
  options: { strict?: boolean } = {},
): boolean {
  if (options.strict) {
    return reports.every((r) => r.result.findings.length === 0);
  }
  return reports.every((r) => r.result.ok);
}
