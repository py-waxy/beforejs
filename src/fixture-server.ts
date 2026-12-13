import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FIXTURES_DIR = path.resolve(HERE, "../test/fixtures");

const LIVE_PAGES: Record<string, string> = {
  "/product/example": "live-product.html",
  "/categories": "live-categories.html",
  "/sitemap.xml": "sitemap.xml",
};

export type FixtureServer = {
  url: string;
  close: () => Promise<void>;
};

export async function startFixtureServer(
  fixturesDir: string = FIXTURES_DIR,
): Promise<FixtureServer> {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const route = url.pathname.replace(/\/$/, "") || "/";
    const key = route === "" ? "/" : route;
    const fileName = LIVE_PAGES[key] ?? LIVE_PAGES[route];
    if (!fileName) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    const filePath = path.join(fixturesDir, fileName);
    if (!fs.existsSync(filePath)) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(`Missing fixture: ${fileName}`);
      return;
    }
    const body = fs.readFileSync(filePath);
    const type = fileName.endsWith(".xml")
      ? "application/xml; charset=utf-8"
      : "text/html; charset=utf-8";
    res.writeHead(200, { "Content-Type": type });
    res.end(body);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (address == null || typeof address === "string") {
    throw new Error("Failed to bind fixture server");
  }
  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
