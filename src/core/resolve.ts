import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ctxflowDir, getProjectRoot, safeWriteFile } from "./paths.js";
import { splitPatch } from "./changes.js";

/**
 * Merge conflicts on lines both sides had to change.
 *
 * When Jimin applies Stefano's uncommitted code and then extends one of Stefano's lines
 * (say, adds an option to a signature Stefano just changed), git still conflicts at
 * merge time: it compares both branches with the old common ancestor, where the line was
 * different on both sides. But ctxflow knows Jimin's line was written on top of
 * Stefano's version. Using that version as the merge base, the same merge is clean:
 * relative to it, Stefano changed nothing more on that line and Jimin made one edit.
 *
 * So `ctxflow apply` records exactly what it applied, on the shared ctxflow branch, and
 * `ctxflow resolve` re-merges conflicted files against those recorded versions.
 *
 * A record only describes the branch of the worker who applied it. With three or more
 * workers, using someone else's record would be wrong: if Jimin applied Stefano's code but
 * Minsu never did, Stefano's version is no base for Minsu's branch, and a "clean" merge
 * against it would quietly drop Stefano's lines. So each record names the applier's
 * branch, and only records from a branch on one side of the merge are used.
 */

export interface AppliedEntry {
  file: string;
  /** Teammate the code came from. */
  from: string;
  from_session: string;
  /** Blob IDs before and after their change (from the patch's index line). */
  pre: string | null;
  post: string | null;
  /** The patch section that was applied, to rebuild `post` where that blob is missing. */
  section: string;
  applied_at: string;
  /** Branch the applier was on. Records without one (detached HEAD, older ctxflow) are not used. */
  branch?: string | null;
}

export interface AppliedRecord {
  entries: AppliedEntry[];
}

export function appliedDir(): string {
  return path.join(ctxflowDir(), "applied");
}

export function appliedFile(sessionId: string): string {
  if (!/^[\w-]+$/.test(sessionId) || sessionId.length > 128) throw new Error(`Invalid ID: ${sessionId}`);
  return path.join(appliedDir(), `${sessionId}.json`);
}

function git(args: string[], opts: { env?: Record<string, string>; input?: string; cwd?: string } = {}): string {
  return execFileSync("git", args, {
    cwd: opts.cwd ?? getProjectRoot(),
    encoding: "utf-8",
    env: { ...process.env, ...opts.env },
    input: opts.input,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function tryGit(args: string[], opts: { env?: Record<string, string>; input?: string } = {}): string | null {
  try {
    return git(args, opts);
  } catch {
    return null;
  }
}

const NULL_OID = /^0+$/;

/** Pre- and post-image blob IDs from a section's `index <pre>..<post>` line. */
export function sectionBlobs(section: string): { pre: string | null; post: string | null } {
  const m = section.match(/^index ([0-9a-f]+)\.\.([0-9a-f]+)/m);
  if (!m) return { pre: null, post: null };
  return {
    pre: NULL_OID.test(m[1]) ? null : m[1],
    post: NULL_OID.test(m[2]) ? null : m[2],
  };
}

export function readApplied(sessionId: string): AppliedRecord {
  try {
    const raw = JSON.parse(fs.readFileSync(appliedFile(sessionId), "utf-8")) as AppliedRecord;
    return Array.isArray(raw?.entries) ? raw : { entries: [] };
  } catch {
    return { entries: [] };
  }
}

/** Remember which teammate versions this worker applied (latest per file and teammate). */
export function recordApplied(
  sessionId: string,
  from: { name: string; session_id: string },
  patch: string,
  files: string[],
): void {
  const sections = splitPatch(patch);
  const record = readApplied(sessionId);
  const now = new Date().toISOString();
  const branch = tryGit(["symbolic-ref", "-q", "--short", "HEAD"])?.trim() || null;
  for (const file of files) {
    const section = sections.get(file);
    if (!section) continue;
    record.entries = record.entries.filter((e) => !(e.file === file && e.from_session === from.session_id));
    record.entries.push({ file, from: from.name, from_session: from.session_id, ...sectionBlobs(section), section, applied_at: now, branch });
  }
  safeWriteFile(appliedFile(sessionId), appliedDir(), JSON.stringify(record, null, 2));
}

/**
 * Every applied record available here: the local .ctxflow state if this checkout runs
 * ctxflow, plus the shared ctxflow branch on the remote (so the person merging needs
 * nothing but this command).
 */
export function loadAllApplied(): AppliedEntry[] {
  const entries: AppliedEntry[] = [];
  const seen = new Set<string>();
  const add = (rec: AppliedRecord): void => {
    for (const e of rec.entries ?? []) {
      if (typeof e?.file !== "string" || typeof e?.section !== "string") continue;
      const key = `${e.from_session}:${e.file}:${e.post}:${e.applied_at}`;
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push(e);
    }
  };

  try {
    for (const f of fs.readdirSync(appliedDir()).filter((n) => n.endsWith(".json"))) {
      try {
        add(JSON.parse(fs.readFileSync(path.join(appliedDir(), f), "utf-8")));
      } catch { /* skip unreadable */ }
    }
  } catch { /* no local state */ }

  if (tryGit(["fetch", "-q", "origin", "ctxflow"]) !== null) {
    const list = tryGit(["ls-tree", "--name-only", "FETCH_HEAD", "applied/"]) ?? "";
    for (const name of list.split("\n").filter((n) => n.endsWith(".json"))) {
      const content = tryGit(["show", `FETCH_HEAD:${name}`]);
      if (!content) continue;
      try {
        add(JSON.parse(content));
      } catch { /* skip unreadable */ }
    }
  }
  return entries;
}

/** The teammate version a record stands for, as a blob in this repository. */
function recordedVersion(entry: AppliedEntry): string | null {
  if (entry.post && tryGit(["cat-file", "-e", `${entry.post}^{blob}`]) !== null) return entry.post;
  if (!entry.pre || tryGit(["cat-file", "-e", `${entry.pre}^{blob}`]) === null) return null;
  // Rebuild it from the version it was based on plus the recorded section.
  const indexFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ctxflow-resolve-")), "index");
  const env = { GIT_INDEX_FILE: indexFile };
  try {
    git(["update-index", "--add", "--cacheinfo", `100644,${entry.pre},${entry.file}`], { env });
    git(["apply", "--cached", "-"], { env, input: entry.section });
    const line = git(["ls-files", "-s", "--", entry.file], { env }).trim();
    return line.split(/\s+/)[1] ?? null;
  } catch {
    return null;
  } finally {
    fs.rmSync(path.dirname(indexFile), { recursive: true, force: true });
  }
}

/** Branch name without a remote prefix (`origin/b` and `remotes/origin/b` both give `b`). */
function shortBranch(name: string, remotes: string[]): string {
  let n = name.replace(/^refs\//, "").replace(/^heads\//, "").replace(/^remotes\//, "");
  for (const r of remotes) {
    if (n.startsWith(`${r}/`)) {
      n = n.slice(r.length + 1);
      break;
    }
  }
  return n;
}

/**
 * Names of the branches on the two sides of the conflicted merge (or rebase): the branch
 * checked out, the refs pointing at the incoming commit, and the branch named in the merge
 * message (for `git pull <url> <branch>`, which leaves no ref). Remote prefixes are
 * dropped, so `origin/b` matches a record made on a local branch `b`.
 */
export function mergeSides(): Set<string> {
  const remotes = (tryGit(["remote"]) ?? "").split("\n").map((r) => r.trim()).filter(Boolean);
  const names = new Set<string>();
  const add = (n: string | null | undefined): void => {
    const s = n?.trim();
    if (s && s !== "HEAD") names.add(shortBranch(s, remotes));
  };
  const gitPath = (p: string): string =>
    path.resolve(getProjectRoot(), (tryGit(["rev-parse", "--git-path", p]) ?? "").trim());
  const readFile = (p: string): string | null => {
    try {
      return fs.readFileSync(gitPath(p), "utf-8");
    } catch {
      return null;
    }
  };

  add(tryGit(["symbolic-ref", "-q", "--short", "HEAD"]));

  // Rebase: HEAD is detached on the upstream; the branch being replayed is named here.
  for (const dir of ["rebase-merge", "rebase-apply"]) add(readFile(`${dir}/head-name`));

  for (const head of ["MERGE_HEAD", "REBASE_HEAD", "CHERRY_PICK_HEAD"]) {
    const oid = tryGit(["rev-parse", "-q", "--verify", head])?.trim();
    if (!oid) continue;
    const refs = tryGit(["for-each-ref", "--points-at", oid, "--format=%(refname)", "refs/heads", "refs/remotes"]) ?? "";
    for (const ref of refs.split("\n")) add(ref);
  }

  const msg = readFile("MERGE_MSG") ?? "";
  for (const m of msg.matchAll(/^Merge (?:remote-tracking )?branch(?:es)? (.+?)(?: of .*)?(?: into .*)?$/gm)) {
    for (const q of m[1].matchAll(/'([^']+)'/g)) add(q[1]);
  }
  return names;
}

export interface ResolveResult {
  resolved: { file: string; from: string }[];
  unresolved: string[];
}

function writeBlob(dir: string, name: string, oid: string): string {
  const file = path.join(dir, name);
  fs.writeFileSync(file, execFileSync("git", ["cat-file", "blob", oid], { cwd: getProjectRoot(), maxBuffer: 64 * 1024 * 1024 }));
  return file;
}

function stageBlob(file: string, stage: 2 | 3): string | null {
  const out = tryGit(["ls-files", "-u", "--", file]) ?? "";
  for (const line of out.split("\n")) {
    const m = line.match(/^\d+ ([0-9a-f]+) (\d)\t/);
    if (m && Number(m[2]) === stage) return m[1];
  }
  return null;
}

/**
 * Re-merge each conflicted file against the teammate versions recorded by `ctxflow apply`.
 * A file is resolved only when one of those merges is entirely clean; anything else is
 * left exactly as git left it.
 */
export function resolveConflicts(): ResolveResult {
  const conflicted = (tryGit(["diff", "--name-only", "--diff-filter=U"]) ?? "").split("\n").filter(Boolean);
  const result: ResolveResult = { resolved: [], unresolved: [] };
  if (conflicted.length === 0) return result;

  // Only what was applied on one of the two branches being merged.
  const sides = mergeSides();
  const entries = loadAllApplied().filter((e) => typeof e.branch === "string" && sides.has(e.branch));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ctxflow-resolve-"));
  try {
    for (const file of conflicted) {
      const ours = stageBlob(file, 2);
      const theirs = stageBlob(file, 3);
      let done = false;
      if (ours && theirs) {
        // Most recent first: the latest version applied is the closest base.
        const candidates = entries
          .filter((e) => e.file === file)
          .sort((a, b) => b.applied_at.localeCompare(a.applied_at));
        for (const entry of candidates) {
          const base = recordedVersion(entry);
          if (!base) continue;
          const oursFile = writeBlob(tmp, "ours", ours);
          const baseFile = writeBlob(tmp, "base", base);
          const theirsFile = writeBlob(tmp, "theirs", theirs);
          let merged: Buffer;
          try {
            // Exit 0 only when there is no conflict at all.
            merged = execFileSync("git", ["merge-file", "-p", oursFile, baseFile, theirsFile], {
              cwd: getProjectRoot(),
              maxBuffer: 64 * 1024 * 1024,
              stdio: ["ignore", "pipe", "pipe"],
            });
          } catch {
            continue;
          }
          fs.writeFileSync(path.join(getProjectRoot(), file), merged);
          git(["add", "--", file]);
          result.resolved.push({ file, from: entry.from });
          done = true;
          break;
        }
      }
      if (!done) result.unresolved.push(file);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return result;
}
