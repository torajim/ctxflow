import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.js";
import { createUser } from "../src/auth.js";
import { createServer } from "../src/server.js";

async function withServer(fn) {
  const db = openDb();
  createUser(db, "ana@example.com", "pw123456");
  const server = createServer(db).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally { server.close(); }
}

test("login, then use the API with the session cookie", async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/login`, {
      method: "POST", body: JSON.stringify({ email: "ana@example.com", password: "pw123456" }),
    });
    assert.equal(res.status, 200);
    const cookie = res.headers.get("set-cookie").split(";")[0];
    const me = await (await fetch(`${base}/api/me`, { headers: { cookie } })).json();
    assert.equal(me.email, "ana@example.com");
    await fetch(`${base}/api/todos`, { method: "POST", headers: { cookie }, body: JSON.stringify({ title: "ship it" }) });
    const todos = await (await fetch(`${base}/api/todos`, { headers: { cookie } })).json();
    assert.deepEqual(todos.map((t) => t.title), ["ship it"]);
  });
});

test("rejects wrong passwords", async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/login`, {
      method: "POST", body: JSON.stringify({ email: "ana@example.com", password: "nope" }),
    });
    assert.equal(res.status, 401);
  });
});
