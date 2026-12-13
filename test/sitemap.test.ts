import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { urlsFromSitemap } from "../dist/sitemap.js";

describe("urlsFromSitemap", () => {
  it("parses urlset entries and respects maxUrls", async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <urlset>
        <url><loc>https://example.com/a</loc></url>
        <url><loc>https://example.com/b</loc></url>
        <url><loc>https://example.com/c</loc></url>
      </urlset>`;

    const fetchImpl: typeof fetch = async () =>
      new Response(xml, { status: 200, headers: { "Content-Type": "application/xml" } });

    const urls = await urlsFromSitemap("https://example.com/sitemap.xml", {
      maxUrls: 2,
      fetchImpl,
    });
    assert.deepEqual(urls, [
      "https://example.com/a",
      "https://example.com/b",
    ]);
  });

  it("walks a sitemap index one level deep", async () => {
    const index = `<?xml version="1.0"?>
      <sitemapindex>
        <sitemap><loc>https://example.com/products.xml</loc></sitemap>
      </sitemapindex>`;
    const child = `<?xml version="1.0"?>
      <urlset>
        <url><loc>https://example.com/product/1</loc></url>
      </urlset>`;

    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      const body = url.endsWith("products.xml") ? child : index;
      return new Response(body, { status: 200 });
    };

    const urls = await urlsFromSitemap("https://example.com/sitemap.xml", {
      fetchImpl,
    });
    assert.deepEqual(urls, ["https://example.com/product/1"]);
  });
});
