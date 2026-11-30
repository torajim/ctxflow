import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ctxflowDir, getProjectRoot, safeWriteFile } from "./paths.js";
import { logDebug } from "./log.js";

/**
 * Teammates' work in progress, as real code.
 *
 * Notes tell a teammate's assistant what someone intends; they cannot tell it the exact
 * lines that changed. Without those, it hedges against code it cannot see (a fallback
 * for a column that is about to be renamed) or edits the same lines in its own way, and
 * the merge conflicts even when both sides agreed on the design. So each worker's diff
 * against the shared base is published next to its notes, where teammates can read it
 * and, when they build on it, apply it: git merges identical changes cleanly.
 */

/** Patches above this size are not shared (only the per-file summary is). */
export const MAX_PATCH_BYTES = 256 * 1024;

/** ctxflow's own state and Claude Code's local settings are never part of the work. */
const EXCLUDES = [":(exclude).ctxflow", ":(exclude).claude"];

export interface FileStat {
  path: string;
  added: number;
  removed: number;
}

export interface ChangesMeta {
  /** Commit the diff is taken against: where this branch left the shared default branch. */
  base: string;
  updated_at: string;
  files: FileStat[];
  /** The patch was too large to share; only `files` is available. */
  truncated: boolean;
}

export interface WorkerChanges {
  meta: ChangesMeta;
  patch: string;
}

export function changesDir(): string {
  return path.join(ctxflowDir(), "changes");
}

function sanitize(id: string): string {
  if (!/^[\w-]+$/.test(id) || id.length > 128) throw new Error(`Invalid ID: ${id}`);
  return id;
}

export function changesPatchFile(sessionId: string): string {
  return path.join(changesDir(), `${sanitize(sessionId)}.patch`);
}

export function changesMetaFile(sessionId: string): string {
  return path.join(changesDir(), `${sanitize(sessionId)}.json`);
}

function git(args: string[], opts: { env?: Record<string, string>; input?: string } = {}): string {
  return execFileSync("git", args, {
    cwd: getProjectRoot(),
    encoding: "utf-8",
    env: { ...process.env, ...opts.env },
    input: opts.input,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function tryGit(args: string[]): string | null {
  try {
    return git(args).trim();
  } catch {
    return null;
  }
}

/**
 * The commit this worker's branch started from: its merge-base with the remote's default
 * branch. Teammates have that commit, so a diff against it applies on their side.
 * Without a remote default branch, HEAD (uncommitted changes only).
 */
export function resolveBase(): string | null {
  const head = tryGit(["rev-parse", "--verify", "-q", "HEAD"]);
  if (!head) return null;
  const candidates: string[] = [];
  const originHead = tryGit(["symbolic-ref", "-q", "refs/remotes/origin/HEAD"]);
  if (originHead) candidates.push(originHead);
  candidates.push("refs/remotes/origin/main", "refs/remotes/origin/master");
  for (const ref of candidates) {
    if (!tryGit(["rev-parse", "--verify", "-q", ref])) continue;
    const base = tryGit(["merge-base", "HEAD", ref]);
    if (base) return base;
  }
  return head;
}

/** Plain, applicable diff output whatever the user's diff configuration says. */
const DIFF_FLAGS = [
  "--no-color",
  "--no-ext-diff",
  "--no-textconv",
  "--no-renames",
  "--src-prefix=a/",
  "--dst-prefix=b/",
];

/**
 * Diff of the working tree (tracked changes, commits since the base, and new files that
 * are not ignored) against the base. A throwaway index is used so the user's staging
 * area is left alone.
 */
export function computeChanges(): WorkerChanges | null {
  const base = resolveBase();
  if (!base) return null;
  const indexFile = path.join(ctxflowDir(), `changes-index.tmp.${process.pid}`);
  const env = { GIT_INDEX_FILE: indexFile };
  try {
    // Start from a copy of the user's index: its stat cache lets git skip unchanged
    // files, where a fresh `read-tree` would rehash every tracked file on each run.
    const realIndex = path.resolve(getProjectRoot(), git(["rev-parse", "--git-path", "index"]).trim());
    try {
      fs.copyFileSync(realIndex, indexFile);
    } catch {
      git(["read-tree", "HEAD"], { env });
    }
    git(["add", "-u", "--", "."], { env });
    // New files git would commit. Listed rather than `add -A`, which rejects the exclude
    // pathspecs when .ctxflow is ignored, and would hash all of .ctxflow when it is not.
    const untracked = git(["ls-files", "-z", "--others", "--exclude-standard", "--", ".", ...EXCLUDES], { env })
      .split("\0")
      .filter(Boolean);
    if (untracked.length > 0) {
      git(["add", "--pathspec-from-file=-", "--pathspec-file-nul"], { env, input: untracked.join("\0") });
    }
    const range = ["--cached", base, "--", ".", ...EXCLUDES];
    const numstat = git(["diff", ...DIFF_FLAGS, "--numstat", ...range], { env });
    const files: FileStat[] = numstat
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [a, r, ...p] = line.split("\t");
        return { path: p.join("\t"), added: parseInt(a, 10) || 0, removed: parseInt(r, 10) || 0 };
      });
    let patch = files.length > 0 ? git(["diff", ...DIFF_FLAGS, "--binary", "--full-index", ...range], { env }) : "";
    let truncated = false;
    if (Buffer.byteLength(patch) > MAX_PATCH_BYTES) {
      patch = "";
      truncated = true;
    }
    return {
      meta: { base, updated_at: new Date().toISOString(), files, truncated },
      patch,
    };
  } finally {
    fs.rmSync(indexFile, { force: true });
  }
}

/**
 * Refresh this worker's published changes. Files are only rewritten when the diff
 * changed, so an idle worker doesn't produce a sync commit every few seconds.
 */
export function publishChanges(sessionId: string): boolean {
  let changes: WorkerChanges | null;
  try {
    changes = computeChanges();
  } catch (err) {
    logDebug(`computing changes failed: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
  if (!changes) return false;

  const current = readChanges(sessionId);
  const same =
    current !== null &&
    current.patch === changes.patch &&
    current.meta.base === changes.meta.base &&
    current.meta.truncated === changes.meta.truncated &&
    JSON.stringify(current.meta.files) === JSON.stringify(changes.meta.files);
  if (same) return false;

  safeWriteFile(changesPatchFile(sessionId), changesDir(), changes.patch);
  safeWriteFile(changesMetaFile(sessionId), changesDir(), JSON.stringify(changes.meta, null, 2));
  return true;
}

export function readChanges(sessionId: string): WorkerChanges | null {
  try {
    const meta = JSON.parse(fs.readFileSync(changesMetaFile(sessionId), "utf-8")) as ChangesMeta;
    if (!meta || !Array.isArray(meta.files) || typeof meta.base !== "string") return null;
    let patch = "";
    try {
      patch = fs.readFileSync(changesPatchFile(sessionId), "utf-8");
    } catch {
      // Summary without a patch (e.g. truncated)
    }
    return { meta, patch };
  } catch {
    return null;
  }
}

/** Split a git patch into per-file sections, keyed by path. */
export function splitPatch(patch: string): Map<string, string> {
  const sections = new Map<string, string>();
  const parts = patch.split(/^(?=diff --git )/m).filter((p) => p.startsWith("diff --git "));
  for (const part of parts) {
    const header = part.slice(0, part.indexOf("\n"));
    const m = header.match(/^diff --git a\/(.+) b\/(.+)$/);
    if (!m) continue;
    sections.set(m[2], part);
  }
  return sections;
}

/** Keep only the sections for the given paths (all of them when none are given). */
export function filterPatch(patch: string, paths: string[]): string {
  if (paths.length === 0) return patch;
  const wanted = new Set(paths.map(normalizeRepoPath));
  return [...splitPatch(patch)]
    .filter(([p]) => wanted.has(p) || [...wanted].some((w) => p.startsWith(w.replace(/\/?$/, "/"))))
    .map(([, s]) => s)
    .join("");
}

/** Project-relative path with forward slashes, for a path given relative to the cwd. */
export function normalizeRepoPath(p: string): string {
  const abs = path.resolve(p);
  const rel = path.relative(path.resolve(getProjectRoot()), abs);
  return (rel.startsWith("..") || path.isAbsolute(rel) ? p : rel).split(path.sep).join("/");
}

function applies(patch: string, extra: string[]): boolean {
  try {
    git(["apply", "--check", ...extra, "-"], { input: patch });
    return true;
  } catch {
    return false;
  }
}

/**
 * Where a teammate's change stands relative to this checkout:
 * "present" (the checkout already has it), "pending" (it applies cleanly), or
 * "diverged" (neither, e.g. this checkout changed the same lines differently).
 */
export type ChangeState = "present" | "pending" | "diverged";

export function changeState(patch: string): ChangeState {
  if (!patch) return "diverged";
  if (applies(patch, ["--reverse"])) return "present";
  if (applies(patch, [])) return "pending";
  return "diverged";
}

/**
 * Above this many files, a mixed patch is not checked file by file. Hooks run before
 * every tool call, so their cost has to stay bounded however much a teammate changed.
 */
export const MAX_FILE_CHECKS = 20;

/**
 * Per-file states. The whole patch is checked first (two git calls), which settles the
 * common cases: nothing of it here yet, or all of it here. Only a partly applied or
 * conflicting patch is checked file by file, up to MAX_FILE_CHECKS files; the rest is
 * reported as not here.
 */
export function fileStates(patch: string): Map<string, ChangeState> {
  const sections = splitPatch(patch);
  const states = new Map<string, ChangeState>();
  const whole = changeState(patch);
  if (whole !== "diverged" || sections.size === 1) {
    for (const file of sections.keys()) states.set(file, whole);
    return states;
  }
  let checked = 0;
  for (const [file, section] of sections) {
    states.set(file, checked++ < MAX_FILE_CHECKS ? changeState(section) : "pending");
  }
  return states;
}

export interface ApplyResult {
  applied: string[];
  alreadyPresent: string[];
  failed: string[];
}

/**
 * Bring a teammate's changes into this checkout, file by file. Files that already match
 * are skipped; files that don't apply are left alone and reported.
 */
export function applyPatch(patch: string): ApplyResult {
  const result: ApplyResult = { applied: [], alreadyPresent: [], failed: [] };
  for (const [file, section] of splitPatch(patch)) {
    const state = changeState(section);
    if (state === "present") {
      result.alreadyPresent.push(file);
      continue;
    }
    if (state === "diverged") {
      result.failed.push(file);
      continue;
    }
    try {
      git(["apply", "-"], { input: section });
      result.applied.push(file);
    } catch {
      result.failed.push(file);
    }
  }
  return result;
}

/** Publish "no changes" (used when sharing is turned off, so stale code isn't left behind). */
export function clearChanges(sessionId: string): void {
  const current = readChanges(sessionId);
  if (current && current.meta.files.length === 0 && current.patch === "") return;
  if (!current) return;
  safeWriteFile(changesPatchFile(sessionId), changesDir(), "");
  safeWriteFile(
    changesMetaFile(sessionId),
    changesDir(),
    JSON.stringify({ ...current.meta, updated_at: new Date().toISOString(), files: [], truncated: false }, null, 2),
  );
}
