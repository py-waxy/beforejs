import pc from "picocolors";

const ANSI_RE = /\u001b\[[0-9;]*m/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI_RE, "");
}

export function visibleWidth(text: string): number {
  return stripAnsi(text).length;
}

/** Color when stream is a TTY and NO_COLOR is unset. */
export function useColor(stream: NodeJS.WriteStream): boolean {
  if (process.env.NO_COLOR != null && process.env.NO_COLOR !== "") {
    return false;
  }
  if (process.env.FORCE_COLOR === "0") return false;
  return Boolean(stream.isTTY);
}

export const style = {
  pass: (s: string) => pc.green(s),
  fail: (s: string) => pc.red(s),
  high: (s: string) => pc.red(s),
  medium: (s: string) => pc.yellow(s),
  low: (s: string) => pc.dim(s),
  dim: (s: string) => pc.dim(s),
  bold: (s: string) => pc.bold(s),
  url: (s: string) => pc.cyan(s),
  ok: (s: string) => pc.green(s),
};

const MAX_BOX_WIDTH = 88;
const MIN_BOX_WIDTH = 40;

export function boxWidth(preferred?: number): number {
  const cols =
    preferred ??
    (typeof process.stdout.columns === "number" ? process.stdout.columns : 80);
  return Math.max(MIN_BOX_WIDTH, Math.min(MAX_BOX_WIDTH, cols - 2));
}

/**
 * Wrap content lines in a rounded Unicode card.
 * Content lines are padded to `innerWidth`; ANSI codes do not count toward width.
 */
export function box(lines: string[], width?: number): string {
  const outer = boxWidth(width);
  const contentWidth = outer - 2;

  const pad = (line: string): string => {
    const w = visibleWidth(line);
    if (w >= contentWidth) return line;
    return line + " ".repeat(contentWidth - w);
  };

  const top = `╭${"─".repeat(contentWidth)}╮`;
  const bottom = `╰${"─".repeat(contentWidth)}╯`;
  const body = lines.map((line) => `│${pad(line)}│`);
  return [top, ...body, bottom].join("\n");
}
