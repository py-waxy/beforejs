import { load, type CheerioAPI } from "cheerio";

export type PageSignals = {
  title: string | null;
  canonical: string | null;
  robots: string | null;
  h1s: string[];
  mainText: string;
  mainWordCount: number;
  links: string[];
  jsonLdTypes: string[];
};

function cleanText(value: string | undefined | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function metaContent($: CheerioAPI, name: string): string | null {
  const byName = $(`meta[name="${name}"]`).attr("content");
  if (byName != null) {
    const cleaned = cleanText(byName);
    return cleaned || null;
  }
  const byProperty = $(`meta[property="${name}"]`).attr("content");
  if (byProperty != null) {
    const cleaned = cleanText(byProperty);
    return cleaned || null;
  }
  return null;
}

function collectJsonLdTypes(raw: string): string[] {
  const types = new Set<string>();

  function walk(value: unknown): void {
    if (value == null) return;
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    if (typeof value !== "object") return;
    const obj = value as Record<string, unknown>;
    const typeValue = obj["@type"];
    if (typeof typeValue === "string" && typeValue.trim()) {
      types.add(typeValue.trim());
    } else if (Array.isArray(typeValue)) {
      for (const item of typeValue) {
        if (typeof item === "string" && item.trim()) types.add(item.trim());
      }
    }
    if (obj["@graph"] != null) walk(obj["@graph"]);
  }

  try {
    walk(JSON.parse(raw));
  } catch {
    // Invalid JSON-LD is ignored for signal extraction.
  }
  return [...types].sort();
}

/**
 * Strip script/style and Next.js flight payloads so word counts reflect
 * visible content, not bundled data Google would not show in a snippet.
 */
export function stripNonContent($: CheerioAPI): void {
  $("script, style, noscript, template").remove();
}

export function extractSignals(html: string): PageSignals {
  const $ = load(html);

  const title = cleanText($("title").first().text()) || null;
  const canonical =
    cleanText($('link[rel="canonical"]').attr("href") ?? "") || null;
  const robots = metaContent($, "robots");

  const h1s = $("h1")
    .toArray()
    .map((el) => cleanText($(el).text()))
    .filter(Boolean);

  const jsonLdTypes = new Set<string>();
  $('script[type="application/ld+json"]').each((_, el) => {
    for (const typeName of collectJsonLdTypes($(el).html() ?? "")) {
      jsonLdTypes.add(typeName);
    }
  });

  const links = new Set<string>();
  $("a[href]").each((_, el) => {
    const href = cleanText($(el).attr("href") ?? "");
    if (!href || href.startsWith("javascript:") || href === "#") return;
    links.add(href);
  });

  const contentRoot = load(html);
  stripNonContent(contentRoot);
  const mainEl = contentRoot("main").first();
  const mainText = cleanText(
    mainEl.length ? mainEl.text() : contentRoot("body").text() || contentRoot.root().text(),
  );
  const mainWordCount = mainText
    ? mainText.split(/\s+/).filter(Boolean).length
    : 0;

  return {
    title,
    canonical,
    robots,
    h1s,
    mainText,
    mainWordCount,
    links: [...links].sort(),
    jsonLdTypes: [...jsonLdTypes].sort(),
  };
}
