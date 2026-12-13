export type SitemapOptions = {
  maxUrls?: number;
  fetchImpl?: typeof fetch;
};

function extractLocs(xml: string): string[] {
  const locs: string[] = [];
  const re = /<loc>\s*([^<]+?)\s*<\/loc>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml)) != null) {
    const value = match[1]?.trim();
    if (value) locs.push(value);
  }
  return locs;
}

function isSitemapIndex(xml: string): boolean {
  return /<sitemapindex[\s>]/i.test(xml);
}

/**
 * Resolve URL entries from a sitemap or sitemap index, capped for CI.
 */
export async function urlsFromSitemap(
  sitemapUrl: string,
  options: SitemapOptions = {},
): Promise<string[]> {
  const maxUrls = options.maxUrls ?? 50;
  const fetchImpl = options.fetchImpl ?? fetch;
  const seen = new Set<string>();
  const out: string[] = [];

  async function addFrom(url: string, depth: number): Promise<void> {
    if (out.length >= maxUrls) return;
    const response = await fetchImpl(url, {
      headers: { Accept: "application/xml,text/xml,text/plain,*/*" },
    });
    if (!response.ok) {
      throw new Error(`Sitemap fetch failed: ${response.status} ${url}`);
    }
    const xml = await response.text();
    const locs = extractLocs(xml);

    if (depth < 2 && isSitemapIndex(xml)) {
      for (const child of locs) {
        if (out.length >= maxUrls) break;
        await addFrom(child, depth + 1);
      }
      return;
    }

    for (const loc of locs) {
      if (out.length >= maxUrls) break;
      if (seen.has(loc)) continue;
      seen.add(loc);
      out.push(loc);
    }
  }

  await addFrom(sitemapUrl, 0);
  return out;
}
