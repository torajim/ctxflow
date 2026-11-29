// Smoke test after merging: real server + real web client.
const root = process.cwd();
process.env.JWT_SECRET ??= "dev-secret";
const { openDb } = await import(`${root}/src/db.js`);
const { createUser } = await import(`${root}/src/auth.js`);
const { createServer } = await import(`${root}/src/server.js`);
const api = await import(`${root}/client/api.js`);
const db = openDb();
createUser(db, "ana@example.com", "pw123456");
const server = createServer(db).listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;
try {
  await api.login("ana@example.com", "pw123456", base);
  const me = await api.getMe(base);
  await api.addTodo("ship it", base);
  const todos = await api.listTodos(base);
  console.log(`✔ web client: logged in as ${me.email}, loaded ${todos.length} todo`);
} catch (err) {
  console.log(`✖ web client: ${err.status ?? ""} ${err.message}`);
  process.exitCode = 1;
} finally {
  server.close();
}
