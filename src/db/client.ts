import { createClient, type Client } from "@libsql/client";
import { env, readSchemaSql } from "../env.js";

let client: Client | null = null;

export function getDb(): Client {
  if (!client) {
    client =
      env.tursoUrl && env.tursoUrl.startsWith("libsql://")
        ? createClient({ url: env.tursoUrl, authToken: env.tursoToken || undefined })
        : createClient({ url: `file:${env.sqlitePath}` });
  }
  return client;
}

export async function migrate(): Promise<void> {
  const db = getDb();
  const statements = readSchemaSql()
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const sql of statements) {
    await db.execute(sql);
  }
}
