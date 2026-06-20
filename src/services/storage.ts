import { getDb } from "../db/client.js";
import { env } from "../env.js";
import { calcCost, getMonthKey, type FuenteSnapshot } from "../lib/models.js";

export class BudgetError extends Error {
  constructor(
    message: string,
    public code: string,
    public status = 403,
    public extra?: Record<string, unknown>
  ) {
    super(message);
  }
}

export async function getLimitUsd(userId: string, bearerToken?: string): Promise<number> {
  const db = getDb();
  const row = await db.execute({
    sql: "SELECT limit_usd FROM user_entitlements WHERE user_id = ?",
    args: [userId],
  });

  if (row.rows.length > 0) {
    return Number(row.rows[0].limit_usd);
  }

  if (env.zytaBeUrl && bearerToken) {
    try {
      const res = await fetch(`${env.zytaBeUrl}/minerva/uso`, {
        headers: { Authorization: bearerToken },
      });
      if (res.ok) {
        const data = (await res.json()) as { limitUSD: number };
        const limit = Number(data.limitUSD ?? env.defaultBudgetUsd);
        await db.execute({
          sql: `INSERT INTO user_entitlements (user_id, limit_usd, updated_at) VALUES (?, ?, ?)
                ON CONFLICT(user_id) DO UPDATE SET limit_usd = excluded.limit_usd, updated_at = excluded.updated_at`,
          args: [userId, limit, new Date().toISOString()],
        });
        return limit;
      }
    } catch {
      /* fallback */
    }
  }

  const limit = env.defaultBudgetUsd;
  await db.execute({
    sql: `INSERT OR IGNORE INTO user_entitlements (user_id, limit_usd, updated_at) VALUES (?, ?, ?)`,
    args: [userId, limit, new Date().toISOString()],
  });
  return limit;
}

export async function assertBudgetAllowed(userId: string, bearerToken?: string): Promise<void> {
  const monthKey = getMonthKey();
  const limitUSD = await getLimitUsd(userId, bearerToken);
  const db = getDb();
  const usage = await db.execute({
    sql: "SELECT total_cost_usd FROM usage_monthly WHERE user_id = ? AND month_key = ?",
    args: [userId, monthKey],
  });
  const usedUSD = usage.rows.length ? Number(usage.rows[0].total_cost_usd) : 0;

  if (limitUSD === 0) {
    throw new BudgetError(
      "Tu plan no incluye acceso a Minerva. Upgrade tu plan para usar esta función.",
      "MINERVA_NOT_INCLUDED",
      403,
      { limitUSD: 0 }
    );
  }
  if (usedUSD >= limitUSD) {
    throw new BudgetError(
      "Límite mensual de Minerva alcanzado. Upgrade tu plan para continuar.",
      "MINERVA_BUDGET_EXCEEDED",
      403,
      { usedUSD, limitUSD }
    );
  }
}

export async function recordUsage(userId: string, costUSD: number): Promise<void> {
  if (costUSD <= 0) return;
  const monthKey = getMonthKey();
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO usage_monthly (user_id, month_key, total_cost_usd, consultas_count)
          VALUES (?, ?, ?, 1)
          ON CONFLICT(user_id, month_key) DO UPDATE SET
            total_cost_usd = total_cost_usd + excluded.total_cost_usd,
            consultas_count = consultas_count + 1`,
    args: [userId, monthKey, costUSD],
  });
}

export async function getUso(userId: string, bearerToken?: string) {
  const monthKey = getMonthKey();
  const limitUSD = await getLimitUsd(userId, bearerToken);
  const db = getDb();
  const usage = await db.execute({
    sql: "SELECT total_cost_usd, consultas_count FROM usage_monthly WHERE user_id = ? AND month_key = ?",
    args: [userId, monthKey],
  });
  const usedUSD = usage.rows.length ? Number(usage.rows[0].total_cost_usd) : 0;
  const consultasCount = usage.rows.length ? Number(usage.rows[0].consultas_count) : 0;
  const remainingUSD = Math.max(0, limitUSD - usedUSD);
  const percentUsed = limitUSD > 0 ? Math.min(100, (usedUSD / limitUSD) * 100) : 0;

  return {
    monthKey,
    usedUSD: Math.round(usedUSD * 10000) / 10000,
    limitUSD,
    remainingUSD: Math.round(remainingUSD * 10000) / 10000,
    consultasCount,
    percentUsed: Math.round(percentUsed * 10) / 10,
  };
}

export async function persistConsulta(data: {
  userId: string;
  query: string;
  respuesta: string;
  fuentes: FuenteSnapshot[];
  inputTokens: number;
  outputTokens: number;
  ragChunksCount: number;
  durationMs: number;
  model: string;
}): Promise<string> {
  const id = crypto.randomUUID();
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO consultas (id, user_id, query, respuesta, fuentes, input_tokens, output_tokens, rag_chunks_count, model, duration_ms, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      data.userId,
      data.query,
      data.respuesta,
      JSON.stringify(data.fuentes),
      data.inputTokens,
      data.outputTokens,
      data.ragChunksCount,
      data.model,
      data.durationMs,
      new Date().toISOString(),
    ],
  });
  return id;
}

export function estimatedCost(model: string, inputTokens: number, outputTokens: number): number {
  return calcCost(model, inputTokens, outputTokens);
}
