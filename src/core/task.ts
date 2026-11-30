import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { nanoid } from "nanoid";
import {
  TaskSchema,
  WorkerSchema,
  SessionSchema,
  type Task,
  type Worker,
  type Session,
} from "./schema.js";
import {
  taskFile,
  tasksDir,
  workerFile,
  workersDir,
  sessionFile,
  sessionsDir,
  contextFile,
  currentSessionFile,
  bindingFile,
  bindingsDir,
  ctxflowDir,
  ensureDirs,
  getProjectRoot,
  safeWriteFile,
} from "./paths.js";
import { withLock } from "./lock.js";
import { logDebug } from "./log.js";
import { loadConfig } from "./config.js";

// --- Atomic file write (with path safety) ---

function writeFileAtomic(filePath: string, parentDir: string, data: string): void {
  safeWriteFile(filePath, parentDir, data);
}

// --- Identity (from git config) ---

export function getMe(): string | null {
  if (process.env.CTXFLOW_WORKER) return process.env.CTXFLOW_WORKER;
  try {
    const name = execFileSync("git", ["config", "user.name"], {
      cwd: getProjectRoot(),
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
    return name || null;
  } catch {
    return null;
  }
}

// --- Sessions ---

export function createSession(
  name: string,
  taskId: string,
  daemonPid: number | null = null,
): Session {
  ensureDirs();
  const sessionId = nanoid(8);
  const session: Session = {
    session_id: sessionId,
    name,
    task_id: taskId,
    daemon_pid: daemonPid,
    created_at: new Date().toISOString(),
  };
  writeFileAtomic(sessionFile(sessionId), sessionsDir(), JSON.stringify(session, null, 2));
  return session;
}

export function getSession(sessionId: string): Session | null {
  try {
    const raw = JSON.parse(fs.readFileSync(sessionFile(sessionId), "utf-8"));
    return SessionSchema.parse(raw);
  } catch (err) {
    if (err instanceof SyntaxError) {
      logDebug(`corrupted session file for ${sessionId}: ${err.message}`);
    }
    return null;
  }
}

export function updateSessionDaemonPid(sessionId: string, pid: number): void {
  withLock(`session-${sessionId}`, () => {
    const session = getSession(sessionId);
    if (!session) return;
    session.daemon_pid = pid;
    writeFileAtomic(sessionFile(sessionId), sessionsDir(), JSON.stringify(session, null, 2));
  });
}

export function listSessions(): Session[] {
  try {
    const files = fs.readdirSync(sessionsDir()).filter((f) => f.endsWith(".json"));
    return files
      .map((f) => {
        try {
          const raw = JSON.parse(fs.readFileSync(`${sessionsDir()}/${f}`, "utf-8"));
          return SessionSchema.parse(raw);
        } catch (err) {
          if (err instanceof SyntaxError) {
            logDebug(`corrupted session file ${f}: ${err.message}`);
          }
          return null;
        }
      })
      .filter((s): s is Session => s !== null);
  } catch {
    return [];
  }
}

export function removeSession(sessionId: string): void {
  try {
    fs.unlinkSync(sessionFile(sessionId));
  } catch {
    // Already removed
  }
  removeBindingsFor(sessionId);
}

function readCurrentSessionFile(): string | null {
  try {
    return fs.readFileSync(currentSessionFile(), "utf-8").trim() || null;
  } catch {
    return null;
  }
}

function isValidClaudeSessionId(id: string): boolean {
  return /^[\w-]{1,128}$/.test(id);
}

function readBinding(claudeSessionId: string): string | null {
  try {
    return fs.readFileSync(bindingFile(claudeSessionId), "utf-8").trim() || null;
  } catch {
    return null;
  }
}

function isBoundToOtherClaudeSession(sessionId: string, claudeSessionId: string): boolean {
  try {
    return fs.readdirSync(bindingsDir()).some(
      (f) => f !== claudeSessionId && readBinding(f) === sessionId,
    );
  } catch {
    return false;
  }
}

/** Bind a Claude Code session to a ctxflow session (overwrites any previous binding). */
export function bindClaudeSession(claudeSessionId: string, sessionId: string): void {
  safeWriteFile(bindingFile(claudeSessionId), bindingsDir(), sessionId);
}

export function removeBindingsFor(sessionId: string): void {
  try {
    for (const f of fs.readdirSync(bindingsDir())) {
      if (readBinding(f) === sessionId) {
        fs.unlinkSync(bindingFile(f));
      }
    }
  } catch {
    // Nothing bound
  }
}

/**
 * Resolve which ctxflow session the caller belongs to.
 *
 * Several terminals can share one project directory, so the project-wide
 * current-session file alone is ambiguous. Order:
 * 1. CTXFLOW_SESSION env var (explicit)
 * 2. Hooks pass the Claude Code session ID: use its binding, or claim the
 *    current-session file if no other Claude session has claimed it yet.
 * 3. CLI commands run inside Claude's Bash tool: the binding of
 *    CLAUDE_CODE_SESSION_ID, read-only.
 * 4. Otherwise: the current-session file.
 */
export function getCurrentSessionId(claudeSessionId?: string | null): string | null {
  if (process.env.CTXFLOW_SESSION) return process.env.CTXFLOW_SESSION;

  if (!claudeSessionId || !isValidClaudeSessionId(claudeSessionId)) {
    const envClaudeId = process.env.CLAUDE_CODE_SESSION_ID;
    if (envClaudeId && isValidClaudeSessionId(envClaudeId)) {
      const bound = readBinding(envClaudeId);
      if (bound && getSession(bound)) return bound;
    }
    return readCurrentSessionFile();
  }

  const claudeId = claudeSessionId;
  const bound = readBinding(claudeId);
  if (bound) {
    if (getSession(bound)) return bound;
    try { fs.unlinkSync(bindingFile(claudeId)); } catch { /* ignore */ }
  }

  const current = readCurrentSessionFile();
  if (!current || !getSession(current)) return null;
  if (isBoundToOtherClaudeSession(current, claudeId)) return null;
  bindClaudeSession(claudeId, current);
  return current;
}

export function writeCurrentSession(sessionId: string): void {
  safeWriteFile(currentSessionFile(), ctxflowDir(), sessionId);
}

export function clearCurrentSession(sessionId: string): void {
  try {
    const current = fs.readFileSync(currentSessionFile(), "utf-8").trim();
    if (current === sessionId) {
      fs.unlinkSync(currentSessionFile());
    }
  } catch {
    // Already removed or unreadable
  }
}

export function getCurrentSession(): Session | null {
  const sessionId = getCurrentSessionId();
  if (!sessionId) return null;
  return getSession(sessionId);
}

// --- Tasks ---

export function createTask(description: string, createdBy: string): Task {
  ensureDirs();
  const task: Task = {
    id: nanoid(10),
    description,
    created_by: createdBy,
    created_at: new Date().toISOString(),
    status: "active",
  };
  writeFileAtomic(taskFile(task.id), tasksDir(), JSON.stringify(task, null, 2));
  return task;
}

export function getTask(id: string): Task | null {
  try {
    const raw = JSON.parse(fs.readFileSync(taskFile(id), "utf-8"));
    return TaskSchema.parse(raw);
  } catch (err) {
    if (err instanceof SyntaxError) {
      logDebug(`corrupted task file for ${id}: ${err.message}`);
    }
    return null;
  }
}

export function listTasks(): Task[] {
  try {
    const files = fs.readdirSync(tasksDir()).filter((f) => f.endsWith(".json"));
    return files
      .map((f) => {
        try {
          const raw = JSON.parse(
            fs.readFileSync(`${tasksDir()}/${f}`, "utf-8"),
          );
          return TaskSchema.parse(raw);
        } catch (err) {
          if (err instanceof SyntaxError) {
            logDebug(`corrupted task file ${f}: ${err.message}`);
          }
          return null;
        }
      })
      .filter((t): t is Task => t !== null);
  } catch {
    return [];
  }
}

export function updateTaskStatus(
  id: string,
  status: "active" | "done",
): Task | null {
  return withLock(`task-${id}`, () => {
    const task = getTask(id);
    if (!task) return null;
    task.status = status;
    writeFileAtomic(taskFile(id), tasksDir(), JSON.stringify(task, null, 2));
    return task;
  });
}

// --- Workers ---

export function getWorker(sessionId: string): Worker | null {
  try {
    const raw = JSON.parse(fs.readFileSync(workerFile(sessionId), "utf-8"));
    return WorkerSchema.parse(raw);
  } catch (err) {
    if (err instanceof SyntaxError) {
      logDebug(`corrupted worker file for ${sessionId}: ${err.message}`);
    }
    return null;
  }
}

/**
 * A worker whose heartbeat is older than the inactivity threshold is reported as
 * disconnected. This is computed on read instead of written back, so a machine never
 * modifies another worker's file (which would make the shared branch conflict).
 */
function withEffectiveStatus(worker: Worker, thresholdMs: number, now: number): Worker {
  if (
    worker.status !== "disconnected" &&
    now - new Date(worker.last_heartbeat).getTime() > thresholdMs
  ) {
    return { ...worker, status: "disconnected" };
  }
  return worker;
}

export function listWorkers(): Worker[] {
  const thresholdMs = loadConfig().inactiveThresholdMs;
  const now = Date.now();
  return listStoredWorkers().map((w) => withEffectiveStatus(w, thresholdMs, now));
}

function listStoredWorkers(): Worker[] {
  try {
    const files = fs
      .readdirSync(workersDir())
      .filter((f) => f.endsWith(".json"));
    return files
      .map((f) => {
        try {
          const raw = JSON.parse(
            fs.readFileSync(`${workersDir()}/${f}`, "utf-8"),
          );
          return WorkerSchema.parse(raw);
        } catch (err) {
          if (err instanceof SyntaxError) {
            logDebug(`corrupted worker file ${f}: ${err.message}`);
          }
          return null;
        }
      })
      .filter((w): w is Worker => w !== null);
  } catch {
    return [];
  }
}

export function saveWorker(worker: Worker): void {
  ensureDirs();
  writeFileAtomic(workerFile(worker.session_id), workersDir(), JSON.stringify(worker, null, 2));
}

export function createWorker(
  name: string,
  machine: string,
  taskId: string,
  sessionId: string,
): Worker {
  const now = new Date().toISOString();
  const worker: Worker = {
    name,
    session_id: sessionId,
    machine,
    task_id: taskId,
    joined_at: now,
    last_heartbeat: now,
    status: "working",
    files_touched: [],
  };
  saveWorker(worker);
  return worker;
}

/**
 * Refresh the worker's heartbeat. With minIntervalMs, a heartbeat that is still that
 * fresh is left alone, so an otherwise unchanged worker does not create a sync commit
 * on every daemon tick. Returns whether it was refreshed.
 */
export function updateHeartbeat(sessionId: string, minIntervalMs = 0): boolean {
  return withLock(`worker-${sessionId}`, () => {
    const worker = getWorker(sessionId);
    if (!worker) return false;
    if (Date.now() - new Date(worker.last_heartbeat).getTime() < minIntervalMs) return false;
    worker.last_heartbeat = new Date().toISOString();
    saveWorker(worker);
    return true;
  });
}

/** Change a worker's status under its lock, so a concurrent heartbeat update can't undo it. */
export function setWorkerStatus(sessionId: string, status: Worker["status"]): void {
  withLock(`worker-${sessionId}`, () => {
    const worker = getWorker(sessionId);
    if (!worker || worker.status === status) return;
    worker.status = status;
    saveWorker(worker);
  });
}

export function addFileChange(
  sessionId: string,
  filePath: string,
  summary: string,
  status?: Worker["status"],
): void {
  const maxFiles = loadConfig().maxFilesTouched;

  // Normalize to relative path from project root to avoid leaking absolute paths
  let relativePath: string;
  if (path.isAbsolute(filePath)) {
    relativePath = path.relative(getProjectRoot(), filePath);
    // Skip paths that escape the project root
    if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) return;
  } else {
    relativePath = filePath;
  }

  withLock(`worker-${sessionId}`, () => {
    const worker = getWorker(sessionId);
    if (!worker) return;
    const existing = worker.files_touched.find((f) => f.path === relativePath);
    if (existing) {
      existing.summary = summary;
      existing.updated_at = new Date().toISOString();
    } else {
      worker.files_touched.push({
        path: relativePath,
        summary,
        updated_at: new Date().toISOString(),
      });
    }
    if (worker.files_touched.length > maxFiles) {
      worker.files_touched = worker.files_touched.slice(-maxFiles);
    }
    if (status) worker.status = status;
    saveWorker(worker);
  });
}

export function getTaskParticipants(taskId: string): Worker[] {
  return listWorkers().filter((w) => w.task_id === taskId);
}

export function getActiveWorkers(): Worker[] {
  return listWorkers().filter(
    (w) => w.status === "working" || w.status === "idle",
  );
}
