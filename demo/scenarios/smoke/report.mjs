// Smoke test after merging: weekly report on the real schema.
const root = process.cwd();
const { openDb } = await import(`${root}/src/db.js`);
const { createUser } = await import(`${root}/src/auth.js`);
const todos = await import(`${root}/src/todos.js`);
const { completionByUser } = await import(`${root}/src/report.js`);
const db = openDb();
const ana = createUser(db, "ana@example.com", "pw123456");
const a = todos.addTodo(db, ana, "ship it");
todos.addTodo(db, ana, "write docs");
todos.setDone(db, ana, a, true);
try {
  const [row] = completionByUser(db);
  console.log(`✔ weekly report: ${row.email} ${row.done}/${row.total} done`);
} catch (err) {
  console.log(`✖ weekly report: ${err.message}`);
  process.exitCode = 1;
}
