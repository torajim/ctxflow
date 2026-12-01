/**
 * Sharing teammates' uncommitted code: real git, two clones of one project remote that
 * also carries the ctxflow branch.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { setProjectRoot, ensureDirs } from "../../src/core/paths.js";
import { createTask, createSession, createWorker } from "../../src/core/task.js";
import { fullSync } from "../../src/core/sync.js";
import { generateContext } from "../../src/core/context.js";
import {
  computeChanges,
  publishChanges,
  clearChanges,
  readChanges,
  filterPatch,
  applyPatch,
  fileStates,
} from "../../src/core/changes.js";
import { recordApplied, resolveConflicts } from "../../src/core/resolve.js";

let root: string;
let remote: string;

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] });
}

const DB = ["export const schema = `", "CREATE TABLE todos (", "  id INTEGER PRIMARY KEY,", "  user_id INTEGER", ");", "`;", ""].join("\n");
const SERVER = [
  'import { auth } from "./auth.js";',
  "",
  "export function createServer() {",
  "  const handler = auth;",
  "  return handler;",
  "}",
  "",
].join("\n");

function write(dir: string, rel: string, content: string): void {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), content);
}

function clone(name: string): string {
  const dir = path.join(root, name);
  git(root, "clone", "-q", remote, dir);
  git(dir, "config", "user.email", `${name}@test`);
  git(dir, "config", "user.name", name);
  git(dir, "checkout", "-q", "-b", name);
  write(dir, ".gitignore", ".ctxflow/\n.env\n");
  return dir;
}

function startWorker(project: string, name: string): string {
  setProjectRoot(project);
  ensureDirs();
  const task = createTask(`${name}'s task`, name);
  const session = createSession(name, task.id);
  createWorker(name, name + "-host", task.id, session.session_id);
  return session.session_id;
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "ctxflow-changes-"));
  remote = path.join(root, "remote.git");
  const seed = path.join(root, "seed");
  fs.mkdirSync(seed);
  git(seed, "init", "-q", "-b", "main");
  git(seed, "config", "user.email", "seed@test");
  git(seed, "config", "user.name", "seed");
  write(seed, "src/db.js", DB);
  write(seed, "src/server.js", SERVER);
  write(seed, ".gitignore", ".ctxflow/\n.env\n");
  git(seed, "add", "-A");
  git(seed, "commit", "-q", "-m", "base");
  git(root, "clone", "-q", "--bare", seed, remote);
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe("computeChanges", () => {
  it("captures edits, commits since the base and new files, but not ignored or ctxflow files", () => {
    const a = clone("a");
    startWorker(a, "stefano");
    write(a, "src/db.js", DB.replace("user_id", "owner_id"));
    git(a, "commit", "-q", "-am", "rename");
    write(a, "src/report.js", "export const r = 1;\n");
    write(a, ".env", "SECRET=1\n");
    write(a, ".claude/settings.local.json", "{}\n");
    git(a, "add", "src/report.js"); // staged by the user: must stay exactly as it is

    const changes = computeChanges()!;
    expect(changes.meta.files.map((f) => f.path).sort()).toEqual(["src/db.js", "src/report.js"]);
    expect(changes.meta.files.find((f) => f.path === "src/db.js")).toMatchObject({ added: 1, removed: 1 });
    expect(changes.patch).toContain("+  owner_id INTEGER");
    expect(changes.patch).not.toContain("SECRET");
    expect(changes.meta.base).toBe(git(a, "rev-parse", "origin/main").trim());
    expect(git(a, "diff", "--cached", "--name-only").trim()).toBe("src/report.js");
  });

  it("only rewrites the published files when the diff changed", () => {
    const a = clone("a");
    const id = startWorker(a, "stefano");
    write(a, "src/db.js", DB.replace("user_id", "owner_id"));
    expect(publishChanges(id)).toBe(true);
    expect(publishChanges(id)).toBe(false);

    write(a, "src/server.js", SERVER + "// more\n");
    expect(publishChanges(id)).toBe(true);
    expect(readChanges(id)!.meta.files).toHaveLength(2);

    clearChanges(id);
    expect(readChanges(id)!.meta.files).toEqual([]);
    expect(readChanges(id)!.patch).toBe("");
  });

  it("filters a patch by file or directory", () => {
    const a = clone("a");
    startWorker(a, "stefano");
    write(a, "src/db.js", DB.replace("user_id", "owner_id"));
    write(a, "test/db.test.js", "ok\n");
    const { patch } = computeChanges()!;
    expect(filterPatch(patch, ["src/db.js"])).toContain("src/db.js");
    expect(filterPatch(patch, ["src/db.js"])).not.toContain("test/db.test.js");
    expect(filterPatch(patch, ["test"])).toContain("test/db.test.js");
    expect(filterPatch(patch, [])).toBe(patch);
  });
});

describe("teammates' code in context", () => {
  async function twoWorkers(): Promise<{ a: string; b: string; stefano: string; jimin: string }> {
    const a = clone("a");
    const b = clone("b");
    const stefano = startWorker(a, "stefano");
    write(a, "src/db.js", DB.replace("user_id", "owner_id"));
    write(
      a,
      "src/server.js",
      SERVER.replace('import { auth } from "./auth.js";', 'import { auth } from "./auth.js";\nimport { limiter } from "./limiter.js";'),
    );
    publishChanges(stefano);
    await fullSync([stefano]);
    const jimin = startWorker(b, "jimin");
    await fullSync([jimin]);
    return { a, b, stefano, jimin };
  }

  it("lists the teammate's code that is not in this checkout, with how to use it", async () => {
    const { jimin } = await twoWorkers();
    const ctx = generateContext(jimin, "hook");
    expect(ctx).toContain("uncommitted code, not in your checkout: src/db.js (+1 −1), src/server.js (+1 −0)");
    expect(ctx).toContain("`ctxflow diff stefano`");
    expect(ctx).toContain("Write for the merged result");
    expect(ctx).toContain("ctxflow apply <name>");
  });

  it("shows the teammate's diff for the file a tool is about to touch", async () => {
    const { jimin } = await twoWorkers();
    const ctx = generateContext(jimin, "hook", "src/db.js");
    expect(ctx).toContain("stefano has uncommitted changes to src/db.js");
    expect(ctx).toContain("+  owner_id INTEGER");
    expect(ctx).not.toContain("limiter.js");
    expect(generateContext(jimin, "hook", "README.md")).not.toContain("has uncommitted changes to");
  });

  it("applies the teammate's code, after which it is reported as already here", async () => {
    const { b, stefano, jimin } = await twoWorkers();
    setProjectRoot(b);
    const result = applyPatch(filterPatch(readChanges(stefano)!.patch, ["src/db.js"]));
    expect(result).toEqual({ applied: ["src/db.js"], alreadyPresent: [], failed: [] });
    expect(fs.readFileSync(path.join(b, "src/db.js"), "utf-8")).toContain("owner_id");

    const ctx = generateContext(jimin, "hook", "src/db.js");
    expect(ctx).toContain("already in your checkout: src/db.js");
    expect(ctx).toContain("not in your checkout: src/server.js");
    expect(ctx).not.toContain("has uncommitted changes to src/db.js");

    // Applying again is a no-op
    expect(applyPatch(readChanges(stefano)!.patch).alreadyPresent).toEqual(["src/db.js"]);
  });

  it("flags a file both sides changed on the same lines", async () => {
    const { b, stefano, jimin } = await twoWorkers();
    setProjectRoot(b);
    write(b, "src/db.js", DB.replace("user_id", "team_id"));
    expect(fileStates(readChanges(stefano)!.patch).get("src/db.js")).toBe("diverged");
    expect(generateContext(jimin, "hook")).toContain("src/db.js (+1 −1) ⚠ differs from your copy");
    expect(generateContext(jimin, "hook", "src/db.js")).toContain("this will conflict on merge");
    expect(applyPatch(readChanges(stefano)!.patch).failed).toEqual(["src/db.js"]);
  });

  it("building on applied code merges cleanly with the teammate's branch", async () => {
    const { a, b, stefano } = await twoWorkers();
    setProjectRoot(b);
    applyPatch(readChanges(stefano)!.patch);
    // Jimin's own work, kept apart from stefano's lines
    write(b, "src/server.js", fs.readFileSync(path.join(b, "src/server.js"), "utf-8").replace("  return handler;", "  return withRate(handler);"));
    write(b, "src/report.js", "SELECT owner_id FROM todos;\n");
    git(b, "add", "src");
    git(b, "commit", "-q", "-m", "report");
    git(a, "add", "src");
    git(a, "commit", "-q", "-m", "rename");

    const lead = path.join(root, "lead");
    git(root, "clone", "-q", remote, lead);
    git(lead, "config", "user.email", "lead@test");
    git(lead, "config", "user.name", "lead");
    git(lead, "pull", "-q", "--no-rebase", a, "a");
    git(lead, "pull", "-q", "--no-rebase", b, "b");
    const server = fs.readFileSync(path.join(lead, "src/server.js"), "utf-8");
    expect(server).toContain('import { limiter } from "./limiter.js";');
    expect(server).toContain("return withRate(handler);");
    expect(server).not.toContain("<<<<<<<");
  });
});

describe("ctxflow resolve", () => {
  const SIGNATURE = "export function createServer() {";
  const STEFANO_SIG = "export function createServer({ loginLimiter } = {}) {";
  const JIMIN_SIG = "export function createServer({ loginLimiter, rateLimiter } = {}) {";

  /** Stefano changes the signature; Jimin applies it and extends that same line. */
  async function sameLineChange(opts: { record: boolean; stefanoLater?: (s: string) => string }): Promise<string> {
    const a = clone("a");
    const b = clone("b");
    const stefano = startWorker(a, "stefano");
    write(a, "src/server.js", SERVER.replace(SIGNATURE, STEFANO_SIG));
    publishChanges(stefano);
    await fullSync([stefano]);

    const jimin = startWorker(b, "jimin");
    await fullSync([jimin]);
    const patch = readChanges(stefano)!.patch;
    const result = applyPatch(patch);
    if (opts.record) recordApplied(jimin, { name: "stefano", session_id: stefano }, patch, result.applied);
    write(b, "src/server.js", fs.readFileSync(path.join(b, "src/server.js"), "utf-8").replace(STEFANO_SIG, JIMIN_SIG));
    await fullSync([jimin]);

    if (opts.stefanoLater) {
      write(a, "src/server.js", opts.stefanoLater(fs.readFileSync(path.join(a, "src/server.js"), "utf-8")));
    }
    for (const [dir, branch] of [[a, "a"], [b, "b"]]) {
      git(dir, "add", "src");
      git(dir, "commit", "-q", "-m", branch);
      git(dir, "push", "-q", "origin", branch);
    }

    const lead = path.join(root, "lead");
    git(root, "clone", "-q", remote, lead);
    git(lead, "config", "user.email", "lead@test");
    git(lead, "config", "user.name", "lead");
    git(lead, "merge", "-q", "origin/a");
    expect(() => git(lead, "merge", "-q", "origin/b")).toThrow();
    setProjectRoot(lead);
    return lead;
  }

  it("re-merges a line both sides changed against the version that was applied", async () => {
    const lead = await sameLineChange({ record: true });
    expect(resolveConflicts()).toEqual({ resolved: [{ file: "src/server.js", from: "stefano" }], unresolved: [] });
    const server = fs.readFileSync(path.join(lead, "src/server.js"), "utf-8");
    expect(server).toContain(JIMIN_SIG);
    expect(server).not.toContain("<<<<<<<");
    expect(git(lead, "diff", "--name-only", "--diff-filter=U").trim()).toBe("");
  });

  it("keeps later changes the teammate made elsewhere in the file", async () => {
    const lead = await sameLineChange({
      record: true,
      stefanoLater: (s) => s.replace("  return handler;", "  return audited(handler);"),
    });
    expect(resolveConflicts().resolved).toHaveLength(1);
    const server = fs.readFileSync(path.join(lead, "src/server.js"), "utf-8");
    expect(server).toContain(JIMIN_SIG);
    expect(server).toContain("return audited(handler);");
  });

  it("leaves the conflict alone when there is no record of an applied version", async () => {
    const lead = await sameLineChange({ record: false });
    expect(resolveConflicts()).toEqual({ resolved: [], unresolved: ["src/server.js"] });
    expect(fs.readFileSync(path.join(lead, "src/server.js"), "utf-8")).toContain("<<<<<<<");
  });
});

describe("ctxflow resolve with three workers", () => {
  const SIG = "export function createServer() {";
  const S_SIG = "export function createServer({ loginLimiter } = {}) {";
  const J_SIG = "export function createServer({ loginLimiter, rateLimiter } = {}) {";
  const M_SIG = "export function createServer({ loginLimiter, rateLimiter, cors } = {}) {";
  const AUDITED = (s: string) => s.replace("  return handler;", "  return audited(handler);");

  const read = (dir: string) => fs.readFileSync(path.join(dir, "src/server.js"), "utf-8");

  async function share(dir: string, sid: string): Promise<void> {
    setProjectRoot(dir);
    publishChanges(sid);
    await fullSync([sid]);
  }

  async function applyFrom(dir: string, me: string, from: { name: string; session_id: string }): Promise<void> {
    setProjectRoot(dir);
    await fullSync([me]);
    const patch = readChanges(from.session_id)!.patch;
    const result = applyPatch(patch);
    expect(result.applied).toEqual(["src/server.js"]);
    recordApplied(me, from, patch, result.applied);
    await fullSync([me]);
  }

  function push(dir: string, branch: string): void {
    git(dir, "add", "src");
    git(dir, "commit", "-q", "-m", branch);
    git(dir, "push", "-q", "origin", branch);
  }

  function lead(): string {
    const dir = path.join(root, "lead");
    git(root, "clone", "-q", remote, dir);
    git(dir, "config", "user.email", "lead@test");
    git(dir, "config", "user.name", "lead");
    setProjectRoot(dir);
    return dir;
  }

  function mergeConflicts(dir: string, branch: string): void {
    expect(() => git(dir, "merge", "-q", "-m", `merge ${branch}`, `origin/${branch}`)).toThrow();
  }

  it("chain: each worker builds on the previous one, and every merge resolves", async () => {
    const a = clone("a");
    const b = clone("b");
    const c = clone("c");
    const s = startWorker(a, "stefano");
    write(a, "src/server.js", AUDITED(SERVER.replace(SIG, S_SIG)));
    await share(a, s);
    const j = startWorker(b, "jimin");
    await applyFrom(b, j, { name: "stefano", session_id: s });
    write(b, "src/server.js", read(b).replace(S_SIG, J_SIG));
    await share(b, j);
    const m = startWorker(c, "minsu");
    // Jimin's diff already contains Stefano's lines: Minsu applies only Jimin's.
    await applyFrom(c, m, { name: "jimin", session_id: j });
    write(c, "src/server.js", read(c).replace(J_SIG, M_SIG));
    await share(c, m);
    push(a, "a");
    push(b, "b");
    push(c, "c");

    const l = lead();
    git(l, "merge", "-q", "origin/a");
    mergeConflicts(l, "b");
    expect(resolveConflicts()).toEqual({ resolved: [{ file: "src/server.js", from: "stefano" }], unresolved: [] });
    git(l, "commit", "-q", "--no-edit");
    mergeConflicts(l, "c");
    expect(resolveConflicts()).toEqual({ resolved: [{ file: "src/server.js", from: "jimin" }], unresolved: [] });
    expect(read(l)).toBe(AUDITED(SERVER.replace(SIG, M_SIG)));
  });

  it("does not use another worker's record for a branch that never applied that code", async () => {
    const a = clone("a");
    const b = clone("b");
    const c = clone("c");
    const s = startWorker(a, "stefano");
    write(a, "src/server.js", AUDITED(SERVER.replace(SIG, S_SIG)));
    await share(a, s);
    const j = startWorker(b, "jimin");
    await applyFrom(b, j, { name: "stefano", session_id: s });
    // Minsu never applied Stefano's code and rewrites the same line.
    const m = startWorker(c, "minsu");
    write(c, "src/server.js", SERVER.replace(SIG, "export function createServer(opts) {"));
    await share(c, m);
    push(a, "a");
    push(c, "c");

    const l = lead();
    git(l, "merge", "-q", "origin/a");
    mergeConflicts(l, "c");
    // Jimin's record of Stefano's version would "cleanly" drop Stefano's lines here.
    expect(resolveConflicts()).toEqual({ resolved: [], unresolved: ["src/server.js"] });
    expect(read(l)).toContain("<<<<<<<");
    expect(read(l)).toContain("return audited(handler);");
  });

  it("leaves a real conflict between two workers who built on the same code", async () => {
    const a = clone("a");
    const b = clone("b");
    const c = clone("c");
    const s = startWorker(a, "stefano");
    write(a, "src/server.js", SERVER.replace(SIG, S_SIG));
    await share(a, s);
    const j = startWorker(b, "jimin");
    await applyFrom(b, j, { name: "stefano", session_id: s });
    write(b, "src/server.js", read(b).replace(S_SIG, J_SIG));
    await share(b, j);
    const m = startWorker(c, "minsu");
    await applyFrom(c, m, { name: "stefano", session_id: s });
    write(c, "src/server.js", read(c).replace(S_SIG, "export function createServer({ loginLimiter, cors } = {}) {"));
    await share(c, m);
    push(a, "a");
    push(b, "b");
    push(c, "c");

    const l = lead();
    git(l, "merge", "-q", "origin/a");
    mergeConflicts(l, "b");
    expect(resolveConflicts().resolved).toHaveLength(1);
    git(l, "commit", "-q", "--no-edit");
    mergeConflicts(l, "c");
    expect(resolveConflicts()).toEqual({ resolved: [], unresolved: ["src/server.js"] });
  });

  it("finds the branch from the merge message when it was pulled by URL", async () => {
    const a = clone("a");
    const b = clone("b");
    const s = startWorker(a, "stefano");
    write(a, "src/server.js", SERVER.replace(SIG, S_SIG));
    await share(a, s);
    const j = startWorker(b, "jimin");
    await applyFrom(b, j, { name: "stefano", session_id: s });
    write(b, "src/server.js", read(b).replace(S_SIG, J_SIG));
    await share(b, j);
    push(a, "a");
    push(b, "b");

    const l = lead();
    git(l, "pull", "-q", "--no-rebase", a, "a");
    expect(() => git(l, "pull", "-q", "--no-rebase", b, "b")).toThrow();
    expect(resolveConflicts()).toEqual({ resolved: [{ file: "src/server.js", from: "stefano" }], unresolved: [] });
    expect(read(l)).toContain(J_SIG);
  });
});
