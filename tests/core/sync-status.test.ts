import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setProjectRoot, ensureDirs } from "../../src/core/paths.js";
import { readSyncStatus, recordSyncResult } from "../../src/core/sync-status.js";

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ctxflow-syncstatus-"));
  setProjectRoot(tmpDir);
  ensureDirs();
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("sync status", () => {
  it("is empty before the first sync", () => {
    expect(readSyncStatus()).toBeNull();
  });

  it("keeps the last success while a later sync fails, and clears the error on recovery", () => {
    recordSyncResult(null, new Date("2026-11-29T10:00:00Z"));
    recordSyncResult("push failed", new Date("2026-11-29T10:00:05Z"));
    expect(readSyncStatus()).toEqual({
      last_attempt: "2026-11-29T10:00:05.000Z",
      last_success: "2026-11-29T10:00:00.000Z",
      last_error: "push failed",
    });

    recordSyncResult(null, new Date("2026-11-29T10:00:10Z"));
    expect(readSyncStatus()).toEqual({
      last_attempt: "2026-11-29T10:00:10.000Z",
      last_success: "2026-11-29T10:00:10.000Z",
      last_error: null,
    });
  });
});
