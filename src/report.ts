import type { CompareResult } from "./compare.js";
import type { PageSignals } from "./extract.js";

export type RouteReport = {
  url: string;
  result: CompareResult;
};

export type SourceFinding = {
  file: string;
  kind: "client_page" | "dynamic_layout" | "missing_metadata";
  detail: string;
};

function formatList(items: string[], empty = "none"): string {
  if (items.length === 0) return empty;
  return items.join(", ");
}

function formatServerBlock(server: PageSignals): string[] {
  const lines = [
    "Server-rendered",
    `  title: ${server.title ?? "none"}`,
    `  h1: ${formatList(server.h1s)}`,
    `  main text: ${server.mainWordCount} words`,
    `  links: ${server.links.length}`,
  ];
  if (server.canonical) lines.push(`  canonical: ${server.canonical}`);
  if (server.robots) lines.push(`  robots: ${server.robots}`);
  if (server.jsonLdTypes.length) {
    lines.push(`  json-ld: ${formatList(server.jsonLdTypes)}`);
  }
  return lines;
}

function formatOnlyAfterJs(result: CompareResult): string[] {
  const lines = ["Only after JavaScript"];
  const { onlyAfterJs } = result;
  let any = false;
  if (onlyAfterJs.h1s.length) {
    lines.push(`  h1: ${formatList(onlyAfterJs.h1s)}`);
    any = true;
  }
  if (onlyAfterJs.links.length) {
    const shown = onlyAfterJs.links.slice(0, 8);
    const more =
      onlyAfterJs.links.length > shown.length
        ? ` (+${onlyAfterJs.links.length - shown.length} more)`
        : "";
    lines.push(`  links: ${shown.join(", ")}${more}`);
    any = true;
  }
  if (onlyAfterJs.jsonLdTypes.length) {
    lines.push(`  json-ld: ${formatList(onlyAfterJs.jsonLdTypes)}`);
    any = true;
  }
  if (onlyAfterJs.mainText) {
    lines.push(
      `  main text: ${result.server.mainWordCount} → ${result.hydrated.mainWordCount} words`,
    );
    any = true;
  }
  if (!any) lines.push("  none");
  return lines;
}

function formatChanged(result: CompareResult): string[] {
  const lines = ["Changed after paint"];
  const { changedAfterPaint } = result;
  let any = false;
  if (changedAfterPaint.title) {
    lines.push(
      `  title: ${changedAfterPaint.title.server ?? "none"} → ${changedAfterPaint.title.hydrated ?? "none"}`,
    );
    any = true;
  }
  if (changedAfterPaint.canonical) {
    lines.push(
      `  canonical: ${changedAfterPaint.canonical.server ?? "none"} → ${changedAfterPaint.canonical.hydrated ?? "none"}`,
    );
    any = true;
  }
  if (changedAfterPaint.h1) {
    lines.push(
      `  h1: ${changedAfterPaint.h1.server ?? "none"} → ${changedAfterPaint.h1.hydrated ?? "none"}`,
    );
    any = true;
  }
  if (!any) lines.push("  none");
  return lines;
}

export function formatRouteReport(report: RouteReport): string {
  const blocks = [
    report.url,
    "",
    ...formatServerBlock(report.result.server),
    "",
    ...formatOnlyAfterJs(report.result),
    "",
    ...formatChanged(report.result),
  ];
  return blocks.join("\n");
}

export function formatSourceFindings(findings: SourceFinding[]): string {
  if (findings.length === 0) {
    return "No App Router issues found.";
  }
  return findings
    .map((f) => `${f.kind}: ${f.file}\n  ${f.detail}`)
    .join("\n\n");
}

export function reportsOk(reports: RouteReport[]): boolean {
  return reports.every((r) => r.result.ok);
}
