import { style } from "./style.js";

const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;

export type Progress = {
  update: (msg: string) => void;
  succeed: (msg?: string) => void;
  fail: (msg?: string) => void;
  stop: () => void;
};

function clearLine(stream: NodeJS.WriteStream): void {
  if (stream.isTTY) {
    stream.write("\r\x1b[2K");
  }
}

/**
 * Single-line spinner on stderr. No-op when disabled.
 */
export function createProgress(options: {
  enabled: boolean;
  stream?: NodeJS.WriteStream;
}): Progress {
  const stream = options.stream ?? process.stderr;
  const enabled = options.enabled;

  let timer: ReturnType<typeof setInterval> | null = null;
  let frame = 0;
  let message = "";

  const render = (): void => {
    if (!enabled) return;
    const spin = FRAMES[frame % FRAMES.length]!;
    frame += 1;
    clearLine(stream);
    stream.write(`${style.dim(spin)} ${message}`);
  };

  const start = (): void => {
    if (!enabled || timer) return;
    timer = setInterval(render, 80);
    // Allow process to exit if only the spinner is keeping it alive
    if (typeof timer === "object" && "unref" in timer) {
      timer.unref();
    }
  };

  const stopSpin = (): void => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (enabled) clearLine(stream);
  };

  return {
    update(msg: string) {
      message = msg;
      if (!enabled) return;
      start();
      render();
    },
    succeed(msg?: string) {
      stopSpin();
      if (!enabled) return;
      const text = msg === undefined ? message : msg;
      if (text) {
        stream.write(`${style.pass("✓")} ${text}\n`);
      }
    },
    fail(msg?: string) {
      stopSpin();
      // Explicit message only — bare fail() just clears the spinner.
      if (!enabled || msg === undefined) return;
      if (msg) {
        stream.write(`${style.fail("✗")} ${msg}\n`);
      }
    },
    stop() {
      stopSpin();
    },
  };
}
