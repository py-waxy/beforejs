import type { PageSignals } from "./extract.js";

export type ChangedField = {
  server: string | null;
  hydrated: string | null;
};

export type FindingSeverity = "high" | "medium" | "low";

export type FindingId =
  | "title"
  | "h1"
  | "canonical"
  | "main_text"
  | "json_ld"
  | "links";

export type Finding = {
  id: FindingId;
  severity: FindingSeverity;
  summary: string;
  hint: string;
  links?: string[];
};

export type CompareResult = {
  server: PageSignals;
  hydrated: PageSignals;
  onlyAfterJs: {
    h1s: string[];
    links: string[];
    jsonLdTypes: string[];
    mainText: boolean;
  };
  changedAfterPaint: {
    title: ChangedField | null;
    canonical: ChangedField | null;
    h1: ChangedField | null;
  };
  findings: Finding[];
  ok: boolean;
};

const HINTS: Record<FindingId, string> = {
  main_text:
    "Render primary page copy in the SSR HTML (Server Components / initial data), not only after a client fetch.",
  json_ld:
    "Emit JSON-LD in the server HTML (layout/page), not in a client-only effect.",
  title:
    "Keep title identical in SSR and after paint; set it in generateMetadata / server HTML, not a client useEffect.",
  h1: "Keep the H1 identical in SSR and after paint; render it in the server HTML, not a client useEffect.",
  canonical:
    "Keep canonical identical in SSR and after paint; set it in generateMetadata / server HTML, not a client useEffect.",
  links:
    "Extra links after JS are often nav/auth; include them in SSR only if crawlers must see them without JavaScript.",
};

const SEVERITY_ORDER: Record<FindingSeverity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function firstH1(signals: PageSignals): string | null {
  return signals.h1s[0] ?? null;
}

function normalizeComparable(value: string | null): string | null {
  if (value == null) return null;
  const cleaned = value.trim();
  return cleaned ? cleaned : null;
}

function setDiff(hydrated: string[], server: string[]): string[] {
  const present = new Set(server);
  return hydrated.filter((item) => !present.has(item)).sort();
}

/**
 * Thin SSR bodies that later grow into real copy after hydration.
 * A small absolute floor avoids flagging trivial whitespace differences.
 */
function mainTextOnlyAfterJs(server: PageSignals, hydrated: PageSignals): boolean {
  if (hydrated.mainWordCount < 20) return false;
  if (server.mainWordCount === 0 && hydrated.mainWordCount >= 20) return true;
  if (server.mainWordCount < 20 && hydrated.mainWordCount >= server.mainWordCount * 4) {
    return true;
  }
  return false;
}

function buildFindings(
  server: PageSignals,
  hydrated: PageSignals,
  onlyAfterJs: CompareResult["onlyAfterJs"],
  changedAfterPaint: CompareResult["changedAfterPaint"],
): Finding[] {
  const findings: Finding[] = [];

  if (changedAfterPaint.title) {
    findings.push({
      id: "title",
      severity: "high",
      summary: `${changedAfterPaint.title.server ?? "none"} → ${changedAfterPaint.title.hydrated ?? "none"}`,
      hint: HINTS.title,
    });
  }

  if (changedAfterPaint.canonical) {
    findings.push({
      id: "canonical",
      severity: "high",
      summary: `${changedAfterPaint.canonical.server ?? "none"} → ${changedAfterPaint.canonical.hydrated ?? "none"}`,
      hint: HINTS.canonical,
    });
  }

  if (changedAfterPaint.h1) {
    findings.push({
      id: "h1",
      severity: "high",
      summary: `${changedAfterPaint.h1.server ?? "none"} → ${changedAfterPaint.h1.hydrated ?? "none"}`,
      hint: HINTS.h1,
    });
  } else if (onlyAfterJs.h1s.length) {
    findings.push({
      id: "h1",
      severity: "high",
      summary: onlyAfterJs.h1s.join(", "),
      hint: HINTS.h1,
    });
  }

  if (onlyAfterJs.mainText) {
    findings.push({
      id: "main_text",
      severity: "high",
      summary: `${server.mainWordCount} → ${hydrated.mainWordCount} words`,
      hint: HINTS.main_text,
    });
  }

  if (onlyAfterJs.jsonLdTypes.length) {
    findings.push({
      id: "json_ld",
      severity: "medium",
      summary: onlyAfterJs.jsonLdTypes.join(", "),
      hint: HINTS.json_ld,
    });
  }

  if (onlyAfterJs.links.length) {
    findings.push({
      id: "links",
      severity: "low",
      summary: `(${onlyAfterJs.links.length})`,
      hint: HINTS.links,
      links: onlyAfterJs.links,
    });
  }

  return findings.sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity],
  );
}

export function resultPasses(
  result: CompareResult,
  options: { strict?: boolean } = {},
): boolean {
  if (options.strict) return result.findings.length === 0;
  return result.ok;
}

export function compareSignals(
  server: PageSignals,
  hydrated: PageSignals,
): CompareResult {
  const onlyAfterJs = {
    h1s: setDiff(hydrated.h1s, server.h1s),
    links: setDiff(hydrated.links, server.links),
    jsonLdTypes: setDiff(hydrated.jsonLdTypes, server.jsonLdTypes),
    mainText: mainTextOnlyAfterJs(server, hydrated),
  };

  const serverTitle = normalizeComparable(server.title);
  const hydratedTitle = normalizeComparable(hydrated.title);
  const serverCanonical = normalizeComparable(server.canonical);
  const hydratedCanonical = normalizeComparable(hydrated.canonical);
  const serverH1 = normalizeComparable(firstH1(server));
  const hydratedH1 = normalizeComparable(firstH1(hydrated));

  const changedAfterPaint = {
    title:
      serverTitle !== hydratedTitle
        ? { server: serverTitle, hydrated: hydratedTitle }
        : null,
    canonical:
      serverCanonical !== hydratedCanonical
        ? { server: serverCanonical, hydrated: hydratedCanonical }
        : null,
    h1:
      serverH1 !== hydratedH1
        ? { server: serverH1, hydrated: hydratedH1 }
        : null,
  };

  const findings = buildFindings(
    server,
    hydrated,
    onlyAfterJs,
    changedAfterPaint,
  );
  const ok = !findings.some(
    (f) => f.severity === "high" || f.severity === "medium",
  );

  return {
    server,
    hydrated,
    onlyAfterJs,
    changedAfterPaint,
    findings,
    ok,
  };
}
