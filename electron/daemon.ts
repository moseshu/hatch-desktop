import { spawn, type ChildProcess } from "node:child_process";

const API_BASE = process.env.HATCH_API_BASE ?? "http://127.0.0.1:8787";

let daemon: ChildProcess | null = null;

export function getApiBase(): string {
  return API_BASE;
}

/**
 * Optionally supervise a local hatch daemon when HATCH_BIN is provided.
 * Without HATCH_BIN, the desktop shell talks to an already-running daemon.
 */
export function startDaemon(): void {
  const bin = process.env.HATCH_BIN;
  if (!bin || daemon) return;
  daemon = spawn(bin, ["daemon", "run", "--api"], {
    stdio: "inherit",
    env: { ...process.env },
  });
  daemon.on("exit", (code) => {
    console.log(`[hatch-desktop] daemon exited with code ${code}`);
    daemon = null;
  });
}

export function stopDaemon(): void {
  if (!daemon) return;
  daemon.kill();
  daemon = null;
}
