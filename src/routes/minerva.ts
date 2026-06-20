import { Hono } from "hono";
import { authMiddleware, getUser } from "../middleware/auth.js";
import { ragHealth } from "../services/rag.js";
import { MINERVA_MODELS } from "../lib/models.js";
import { getUso } from "../services/storage.js";
import { getDb } from "../db/client.js";

export const minervaRoutes = new Hono();

minervaRoutes.get("/health", async (c) => {
  const ragOk = await ragHealth();
  return c.json({ rag: ragOk ? "ok" : "down" });
});

minervaRoutes.get("/modelos", (c) => c.json(MINERVA_MODELS));

minervaRoutes.use("/uso", authMiddleware);
minervaRoutes.get("/uso", async (c) => {
  const user = getUser(c);
  const bearer = c.req.header("Authorization") ?? undefined;
  return c.json(await getUso(user.userId, bearer));
});

minervaRoutes.use("/historial", authMiddleware);
minervaRoutes.get("/historial", async (c) => {
  const user = getUser(c);
  const page = Math.max(1, Number(c.req.query("page") ?? 1));
  const limit = Math.min(100, Math.max(1, Number(c.req.query("limit") ?? 20)));
  const offset = (page - 1) * limit;
  const db = getDb();

  const count = await db.execute({
    sql: "SELECT COUNT(*) as total FROM consultas WHERE user_id = ?",
    args: [user.userId],
  });
  const total = Number(count.rows[0]?.total ?? 0);

  const rows = await db.execute({
    sql: `SELECT id, query, respuesta, fuentes, input_tokens, output_tokens, rag_chunks_count, model, duration_ms, created_at
          FROM consultas WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    args: [user.userId, limit, offset],
  });

  const data = rows.rows.map((r) => ({
    id: String(r.id),
    userId: user.userId,
    query: String(r.query),
    respuesta: String(r.respuesta),
    fuentes: JSON.parse(String(r.fuentes ?? "[]")),
    inputTokens: Number(r.input_tokens),
    outputTokens: Number(r.output_tokens),
    ragChunksCount: Number(r.rag_chunks_count),
    model: String(r.model),
    durationMs: Number(r.duration_ms),
    createdAt: String(r.created_at),
  }));

  return c.json({
    data,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  });
});

minervaRoutes.use("/terminal-session", authMiddleware);
minervaRoutes.get("/terminal-session", async (c) => {
  const user = getUser(c);
  const db = getDb();
  const row = await db.execute({
    sql: "SELECT state, updated_at FROM terminal_sessions WHERE user_id = ?",
    args: [user.userId],
  });
  if (!row.rows.length) return c.json({ state: null });
  return c.json({ state: JSON.parse(String(row.rows[0].state)), updatedAt: row.rows[0].updated_at });
});

minervaRoutes.put("/terminal-session", async (c) => {
  const user = getUser(c);
  const body = (await c.req.json()) as { state: unknown };
  const db = getDb();
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO terminal_sessions (user_id, state, updated_at) VALUES (?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`,
    args: [user.userId, JSON.stringify(body.state ?? {}), now],
  });
  return c.json({ ok: true, updatedAt: now });
});

minervaRoutes.delete("/terminal-session", async (c) => {
  const user = getUser(c);
  const db = getDb();
  await db.execute({ sql: "DELETE FROM terminal_sessions WHERE user_id = ?", args: [user.userId] });
  return c.body(null, 204);
});
