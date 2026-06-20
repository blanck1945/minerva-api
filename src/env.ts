import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

export const env = {
  port: Number(process.env.PORT ?? 8787),
  jwtSecret: required("JWT_SECRET", "your-secret-key-change-in-production"),
  tursoUrl: process.env.TURSO_DATABASE_URL ?? "",
  tursoToken: process.env.TURSO_AUTH_TOKEN ?? "",
  sqlitePath: process.env.SQLITE_PATH ?? "./data/minerva.db",
  ragUrl: process.env.RAG_SERVER_URL ?? "http://localhost:8001",
  anthropicKey: process.env.ANTHROPIC_API_KEY ?? "",
  geminiKey: process.env.GEMINI_API_KEY ?? "",
  defaultModel: process.env.MINERVA_DEFAULT_MODEL ?? "gemini-2.5-flash",
  defaultBudgetUsd: Number(process.env.MINERVA_DEFAULT_BUDGET_USD ?? 10),
  zytaBeUrl: process.env.ZYTA_BE_URL ?? "",
  corsOrigins: (process.env.CORS_ORIGINS ?? "http://localhost:8890")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
};

export function readSchemaSql(): string {
  return readFileSync(join(__dirname, "db", "schema.sql"), "utf8");
}
