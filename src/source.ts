import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import type { SourceFinding } from "./report.js";

const PAGE_NAMES = new Set(["page.tsx", "page.ts", "page.jsx", "page.js"]);
const LAYOUT_NAMES = new Set([
  "layout.tsx",
  "layout.ts",
  "layout.jsx",
  "layout.js",
]);

function walkFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

function parseSource(filePath: string, sourceText: string): ts.SourceFile {
  const kind = filePath.endsWith(".tsx") || filePath.endsWith(".jsx")
    ? ts.ScriptKind.TSX
    : ts.ScriptKind.TS;
  return ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true, kind);
}

function hasUseClient(sourceText: string, sourceFile: ts.SourceFile): boolean {
  for (const statement of sourceFile.statements) {
    if (!ts.isExpressionStatement(statement)) continue;
    if (!ts.isStringLiteral(statement.expression)) continue;
    const value = statement.expression.text.trim();
    if (value === "use client") return true;
    // Directives must be at the top; stop at the first non-directive.
    break;
  }
  // Also accept a leading comment-stripped match for `"use client"` / `'use client'`.
  return /^\s*['"]use client['"]\s*;?/m.test(sourceText.slice(0, 200));
}

function callsCookiesOrHeaders(sourceFile: ts.SourceFile): boolean {
  let found = false;
  function visit(node: ts.Node): void {
    if (found) return;
    if (ts.isCallExpression(node)) {
      const expr = node.expression;
      if (ts.isIdentifier(expr) && (expr.text === "cookies" || expr.text === "headers")) {
        found = true;
        return;
      }
      if (
        ts.isPropertyAccessExpression(expr) &&
        ts.isIdentifier(expr.name) &&
        (expr.name.text === "cookies" || expr.name.text === "headers")
      ) {
        found = true;
        return;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return found;
}

function hasMetadataExport(sourceFile: ts.SourceFile): boolean {
  for (const statement of sourceFile.statements) {
    if (ts.isVariableStatement(statement)) {
      const isExport = statement.modifiers?.some(
        (m) => m.kind === ts.SyntaxKind.ExportKeyword,
      );
      if (!isExport) continue;
      for (const decl of statement.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.name.text === "metadata") {
          return true;
        }
      }
    }
    if (
      ts.isFunctionDeclaration(statement) &&
      statement.name?.text === "generateMetadata" &&
      statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      return true;
    }
    if (ts.isExportAssignment(statement)) continue;
  }
  return false;
}

function ancestorLayouts(pagePath: string, appRoot: string): string[] {
  const layouts: string[] = [];
  let dir = path.dirname(pagePath);
  const root = path.resolve(appRoot);
  while (true) {
    for (const name of LAYOUT_NAMES) {
      const candidate = path.join(dir, name);
      if (fs.existsSync(candidate)) layouts.push(candidate);
    }
    if (path.resolve(dir) === root) break;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return layouts;
}

function rel(appRoot: string, filePath: string): string {
  const relative = path.relative(appRoot, filePath).split(path.sep).join("/");
  return relative || path.basename(filePath);
}

/**
 * Scan a Next.js App Router directory for client-only pages, dynamic layouts,
 * and indexable pages missing metadata.
 */
export function scanAppRouter(appDir: string): SourceFinding[] {
  const root = path.resolve(appDir);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error(`App directory not found: ${appDir}`);
  }

  const findings: SourceFinding[] = [];
  const files = walkFiles(root);

  for (const filePath of files) {
    const base = path.basename(filePath);
    const sourceText = fs.readFileSync(filePath, "utf8");
    const sourceFile = parseSource(filePath, sourceText);
    const display = rel(root, filePath);

    if (PAGE_NAMES.has(base) && hasUseClient(sourceText, sourceFile)) {
      findings.push({
        file: display,
        kind: "client_page",
        detail: 'page starts with "use client"; first HTML may be a shell',
      });
    }

    if (LAYOUT_NAMES.has(base) && callsCookiesOrHeaders(sourceFile)) {
      findings.push({
        file: display,
        kind: "dynamic_layout",
        detail: "layout calls cookies() or headers(), which forces dynamic rendering",
      });
    }
  }

  for (const filePath of files) {
    const base = path.basename(filePath);
    if (!PAGE_NAMES.has(base)) continue;
    const sourceText = fs.readFileSync(filePath, "utf8");
    const sourceFile = parseSource(filePath, sourceText);
    if (hasUseClient(sourceText, sourceFile)) continue;
    if (hasMetadataExport(sourceFile)) continue;

    const layouts = ancestorLayouts(filePath, root);
    const layoutHasMeta = layouts.some((layoutPath) => {
      const text = fs.readFileSync(layoutPath, "utf8");
      return hasMetadataExport(parseSource(layoutPath, text));
    });
    if (layoutHasMeta) continue;

    findings.push({
      file: rel(root, filePath),
      kind: "missing_metadata",
      detail:
        "no metadata or generateMetadata in this page or an ancestor layout",
    });
  }

  return findings.sort((a, b) => a.file.localeCompare(b.file) || a.kind.localeCompare(b.kind));
}
