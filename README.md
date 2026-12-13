# beforejs

![CI](https://github.com/py-waxy/beforejs/actions/workflows/ci.yml/badge.svg)
![Node 20+](https://img.shields.io/badge/node-20%2B-blue.svg)
![License: MIT](https://img.shields.io/badge/license-MIT-yellow.svg)

**Reports server-rendered content, and what appears only after JavaScript runs.**

## How it works

`beforejs` loads the same URL twice: once as SSR HTML with no JavaScript, once in Chromium after paint, then compares what each view contains.

```text
  URL ──fetch (no JS)──▶ SSR HTML ──extract──▶ signals ─┐
                                                         ├─▶ compare ──▶ exit 0 | 1 | 2
  URL ──Playwright──────▶ DOM HTML ──extract──▶ signals ─┘
```

Fetch waits for the full streamed body (no JavaScript). Hydrate paints the same URL in Chromium. Compare reports signals only after JavaScript, plus title / canonical / H1 changes after paint.

Each side yields title, canonical, robots, H1s, main text, links, and JSON-LD. Scripts, styles, and Next.js flight payloads are ignored for word counts. Compare is fixture-tested; the browser only collects HTML. This is not Google’s renderer; it shows the gap between SSR and a real paint.

### Exit codes

| Exit | Meaning |
| --- | --- |
| `0` | Signals present in SSR and unchanged after paint |
| `1` | Content only after JS, or title / canonical / H1 changed |
| `2` | Bad input or runtime error |

## Install

```sh
npm install -g beforejs
beforejs install          # Chromium for live URL audits
```

File compares and `beforejs source` do not need Chromium.

## Commands

```sh
# Live URL
beforejs https://example.com/product/trail-runner-pro

# Sitemap (default cap: 50)
beforejs --sitemap https://example.com/sitemap.xml --max-urls 20

# Saved HTML (no browser)
beforejs --ssr ssr.html --hydrated painted.html --url https://example.com/page

# JSON for CI
beforejs https://example.com/product/trail-runner-pro --json

# App Router scan (no server)
beforejs source ./app
```

`beforejs source` flags client-only pages, layouts that force dynamic rendering via `cookies()` / `headers()`, and pages missing `metadata` or `generateMetadata`.

### Try offline

```sh
git clone https://github.com/py-waxy/beforejs.git
cd beforejs && npm install && npm run build

node dist/cli.js \
  --ssr test/fixtures/shell-ssr.html \
  --hydrated test/fixtures/shell-hydrated.html \
  --url https://example.com/categories
# → exit 1
```

```text
https://example.com/categories

Server-rendered
  title: Categories
  h1: none
  main text: 0 words
  links: 0

Only after JavaScript
  h1: Shop categories
  links: /categories/apparel, /categories/electronics
  main text: 0 → 21 words

Changed after paint
  h1: none → Shop categories
```

## Develop

```sh
npm install && npm run build
npm run test:unit
npx playwright install chromium && npm run test:integration
```

## License

MIT. See [LICENSE](LICENSE).
