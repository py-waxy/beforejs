import type { PageSignals } from "./extract.js";

export type ChangedField = {
  server: string | null;
  hydrated: string | null;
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
  ok: boolean;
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

  const hasOnlyAfterJs =
    onlyAfterJs.h1s.length > 0 ||
    onlyAfterJs.links.length > 0 ||
    onlyAfterJs.jsonLdTypes.length > 0 ||
    onlyAfterJs.mainText;

  const hasChanged =
    changedAfterPaint.title != null ||
    changedAfterPaint.canonical != null ||
    changedAfterPaint.h1 != null;

  return {
    server,
    hydrated,
    onlyAfterJs,
    changedAfterPaint,
    ok: !hasOnlyAfterJs && !hasChanged,
  };
}
