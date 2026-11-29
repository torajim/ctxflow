import http from "node:http";
import { openDb } from "./db.js";
import { login, userIdFromRequest } from "./auth.js";
import { addTodo, listTodos, setDone } from "./todos.js";

async function readJson(req) {
  let body = "";
  for await (const chunk of req) body += chunk;
  return body ? JSON.parse(body) : {};
}

function send(res, status, data, headers = {}) {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(data));
}

export function createServer(db = openDb()) {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");

      if (req.method === "POST" && url.pathname === "/api/login") {
        const { email, password } = await readJson(req);
        const sid = login(db, email, password);
        if (!sid) return send(res, 401, { error: "invalid credentials" });
        return send(res, 200, { ok: true }, { "set-cookie": `sid=${sid}; HttpOnly; Path=/; SameSite=Lax` });
      }

      const userId = userIdFromRequest(req);
      if (!userId) return send(res, 401, { error: "not logged in" });

      if (req.method === "GET" && url.pathname === "/api/me") {
        const user = db.prepare("SELECT id, email FROM users WHERE id = ?").get(userId);
        return send(res, 200, user);
      }
      if (req.method === "GET" && url.pathname === "/api/todos") {
        return send(res, 200, listTodos(db, userId));
      }
      if (req.method === "POST" && url.pathname === "/api/todos") {
        const { title } = await readJson(req);
        return send(res, 201, { id: addTodo(db, userId, title) });
      }
      const m = url.pathname.match(/^\/api\/todos\/(\d+)$/);
      if (req.method === "PATCH" && m) {
        const { done } = await readJson(req);
        setDone(db, userId, Number(m[1]), done);
        return send(res, 204, null);
      }
      send(res, 404, { error: "not found" });
    } catch (err) {
      send(res, 500, { error: String(err.message ?? err) });
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  createServer(openDb(process.env.DB_FILE ?? "teamtodo.db")).listen(process.env.PORT ?? 3000);
}
