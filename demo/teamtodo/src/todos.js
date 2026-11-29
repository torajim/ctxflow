export function addTodo(db, userId, title) {
  const info = db.prepare("INSERT INTO todos (user_id, title) VALUES (?, ?)").run(userId, title);
  return Number(info.lastInsertRowid);
}

export function listTodos(db, userId) {
  return db.prepare("SELECT id, title, done FROM todos WHERE user_id = ? ORDER BY id").all(userId)
    .map((t) => ({ ...t, done: Boolean(t.done) }));
}

export function setDone(db, userId, todoId, done) {
  db.prepare("UPDATE todos SET done = ? WHERE id = ? AND user_id = ?").run(done ? 1 : 0, todoId, userId);
}
