import { env } from "../env.js";

export const MINERVA_MODELS = [
  {
    id: "gemini-2.5-flash",
    nombre: "Gemini Flash 2.5",
    proveedor: "gemini" as const,
    inputPricePer1M: 0.15,
    outputPricePer1M: 0.6,
    notas: "Más barato. Contexto 1M tokens.",
  },
  {
    id: "gemini-2.5-pro",
    nombre: "Gemini Pro 2.5",
    proveedor: "gemini" as const,
    inputPricePer1M: 1.25,
    outputPricePer1M: 10.0,
    notas: "Mayor calidad Google. Contexto 1M tokens.",
  },
  {
    id: "claude-haiku-4-5-20251001",
    nombre: "Haiku 4.5",
    proveedor: "anthropic" as const,
    inputPricePer1M: 0.8,
    outputPricePer1M: 4.0,
    notas: "Opción económica Anthropic.",
  },
  {
    id: "claude-sonnet-4-6",
    nombre: "Sonnet 4.6",
    proveedor: "anthropic" as const,
    inputPricePer1M: 3.0,
    outputPricePer1M: 15.0,
    notas: "Mayor calidad de análisis Anthropic.",
  },
] as const;

export type MinervaModelId = (typeof MINERVA_MODELS)[number]["id"];

export const VALID_MODEL_IDS = new Set<string>(MINERVA_MODELS.map((m) => m.id));

export interface RagChunk {
  fallo_id: string;
  tribunal: string;
  year: number;
  caratula: string;
  chunk_index: number;
  text: string;
  score_relevancia: number;
  distance: number;
  source_file: string;
}

export interface FuenteSnapshot {
  fallo_id: string;
  tribunal: string;
  year: number;
  caratula: string;
  chunk_index: number;
  score_relevancia: number;
}

export interface ConversationMessage {
  role: "user" | "assistant";
  content: string;
}

export function calcCost(modelId: string, inputTokens: number, outputTokens: number): number {
  const m = MINERVA_MODELS.find((x) => x.id === modelId);
  if (!m) return 0;
  return (inputTokens / 1_000_000) * m.inputPricePer1M + (outputTokens / 1_000_000) * m.outputPricePer1M;
}

function defaultModel(): string {
  return env.defaultModel;
}

export function resolveModel(modelId?: string | null): string {
  if (!modelId) return defaultModel();
  if (!VALID_MODEL_IDS.has(modelId)) {
    throw new Error(`Modelo "${modelId}" no soportado`);
  }
  return modelId;
}

export function getProveedor(modelId: string): "anthropic" | "gemini" {
  return modelId.startsWith("claude-") ? "anthropic" : "gemini";
}

export function getMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}
