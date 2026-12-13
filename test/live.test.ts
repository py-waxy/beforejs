import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { Browser } from "playwright-core";
import { compareSignals } from "../dist/compare.js";
import { extractSignals } from "../dist/extract.js";
import { fetchSsrHtml } from "../dist/fetch-ssr.js";
import { fetchHydratedSignals, launchBrowser } from "../dist/hydrate.js";
import { urlsFromSitemap } from "../dist/sitemap.js";
import { startFixtureServer, type FixtureServer } from "./fixture-server.js";

describe("live SSR vs hydrated", () => {
  let server: FixtureServer;
  let browser: Browser;

  before(async () => {
    server = await startFixtureServer();
    browser = await launchBrowser();
  });

  after(async () => {
    await browser.close();
    await server.close();
  });

  it("reports a product link that appears only after JavaScript", async () => {
    const url = `${server.url}/product/example`;
    const ssr = await fetchSsrHtml(url);
    const hydrated = await fetchHydratedSignals(url, { browser });
    const result = compareSignals(extractSignals(ssr.html), hydrated.signals);
    assert.equal(ssr.status, 200);
    assert.ok(result.server.h1s.includes("Trail Runner Pro"));
    assert.ok(result.onlyAfterJs.links.includes("/stores/nearby"));
    assert.equal(result.ok, false);
  });

  it("reports a categories shell whose H1 appears only after JavaScript", async () => {
    const url = `${server.url}/categories`;
    const ssr = await fetchSsrHtml(url);
    const hydrated = await fetchHydratedSignals(url, { browser });
    const result = compareSignals(extractSignals(ssr.html), hydrated.signals);
    assert.deepEqual(result.server.h1s, []);
    assert.ok(result.onlyAfterJs.h1s.includes("Shop categories"));
    assert.equal(result.onlyAfterJs.mainText, true);
    assert.equal(result.ok, false);
  });

  it("audits sitemap URLs against the fixture host", async () => {
    const sitemapUrl = `${server.url}/sitemap.xml`;
    const urls = await urlsFromSitemap(sitemapUrl, { maxUrls: 10 });
    assert.equal(urls.length, 2);

    const rewritten = urls.map((entry) => {
      const u = new URL(entry);
      u.host = new URL(server.url).host;
      return u.toString();
    });

    for (const url of rewritten) {
      const ssr = await fetchSsrHtml(url);
      assert.equal(ssr.status, 200);
      const hydrated = await fetchHydratedSignals(url, { browser });
      const result = compareSignals(extractSignals(ssr.html), hydrated.signals);
      assert.equal(result.ok, false);
    }
  });
});
