import { chromium, type Browser } from "playwright-core";
import { extractSignals, type PageSignals } from "./extract.js";

export type HydrateOptions = {
  browser?: Browser;
  timeoutMs?: number;
  waitUntil?: "load" | "domcontentloaded" | "networkidle";
};

async function launchBrowser(): Promise<Browser> {
  return chromium.launch({ headless: true });
}

/**
 * Load the URL with JavaScript enabled and return signals from the painted DOM.
 */
export async function fetchHydratedSignals(
  url: string,
  options: HydrateOptions = {},
): Promise<{ html: string; signals: PageSignals }> {
  const ownsBrowser = options.browser == null;
  const browser = options.browser ?? (await launchBrowser());
  const timeout = options.timeoutMs ?? 30_000;
  const waitUntil = options.waitUntil ?? "load";

  try {
    const page = await browser.newPage();
    try {
      await page.goto(url, { waitUntil, timeout });
      const html = await page.content();
      return { html, signals: extractSignals(html) };
    } finally {
      await page.close();
    }
  } finally {
    if (ownsBrowser) await browser.close();
  }
}

export { launchBrowser };
