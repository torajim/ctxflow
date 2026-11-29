import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setProjectRoot, ensureDirs, lockDir } from "../../src/core/paths.js";
import { withLockAsync } from "../../src/core/lock.js";

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ctxflow-lock-"));
  setProjectRoot(tmpDir);
  ensureDirs();
});

afterEach(() => {
  vi.useRealTimers();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("withLockAsync", () => {
  it("keeps the lease fresh while a long operation holds the lock", async () => {
    vi.useFakeTimers();
    const pidFile = path.join(lockDir(), "slow.lock", "pid");
    let finish!: () => void;
    const done = withLockAsync("slow", () => new Promise<void>((r) => (finish = r)));

    const firstTs = JSON.parse(fs.readFileSync(pidFile, "utf-8")).ts;
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    const laterTs = JSON.parse(fs.readFileSync(pidFile, "utf-8")).ts;
    expect(laterTs - firstTs).toBeGreaterThanOrEqual(4 * 60_000);

    finish();
    await done;
    expect(fs.existsSync(path.join(lockDir(), "slow.lock"))).toBe(false);
  });
});
