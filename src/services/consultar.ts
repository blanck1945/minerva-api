import { buildContexto, ragSearch, searchLegalProfiles } from "./rag.js";
import { streamLlm } from "./llm.js";
import {
  assertBudgetAllowed,
  BudgetError,
  estimatedCost,
  persistConsulta,
  recordUsage,
} from "./storage.js";
import type { ConversationMessage, FuenteSnapshot, RagChunk } from "../lib/models.js";
import { resolveModel } from "../lib/models.js";
import { sseEncode } from "../lib/sse.js";

export interface ConsultarInput {
  userId: string;
  query: string;
  model?: string;
  top_k?: number;
  min_score?: number;
  history?: ConversationMessage[];
  bearerToken?: string;
}

export async function runConsultarStream(
  input: ConsultarInput,
  write: (chunk: string) => void
): Promise<void> {
  const startMs = Date.now();
  const model = resolveModel(input.model);

  try {
    await assertBudgetAllowed(input.userId, input.bearerToken);
  } catch (err) {
    if (err instanceof BudgetError) {
      write(sseEncode("error", { message: err.message, code: err.code, ...err.extra }));
      return;
    }
    throw err;
  }

  write(sseEncode("step", { label: "Buscando jurisprudencia relevante…", done: false }));

  let chunks: RagChunk[] = [];
  let perfiles: { area: string; title: string; excerpt: string }[] = [];

  try {
    [perfiles, chunks] = await Promise.all([
      searchLegalProfiles(input.query),
      ragSearch(input.query, { top_k: input.top_k, min_score: input.min_score }),
    ]);
  } catch {
    write(sseEncode("error", { message: "Servicio RAG no disponible", code: "RAG_DOWN" }));
    return;
  }

  write(sseEncode("step", { label: "Buscando jurisprudencia relevante…", done: true }));
  write(sseEncode("step", { label: "Analizando fallos recuperados…", done: true }));

  if (chunks.length === 0) {
    const respuesta = "No encontré jurisprudencia relevante para esta consulta en la base de datos.";
    await persistConsulta({
      userId: input.userId,
      query: input.query,
      respuesta,
      fuentes: [],
      inputTokens: 0,
      outputTokens: 0,
      ragChunksCount: 0,
      durationMs: Date.now() - startMs,
      model,
    });
    write(sseEncode("token", { text: respuesta }));
    write(
      sseEncode("done", {
        respuesta,
        fuentes: [],
        model,
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUSD: 0,
      })
    );
    return;
  }

  const contexto = buildContexto(chunks, perfiles);
  const fuentes: FuenteSnapshot[] = chunks.map((c) => ({
    fallo_id: c.fallo_id,
    tribunal: c.tribunal,
    year: c.year,
    caratula: c.caratula,
    chunk_index: c.chunk_index,
    score_relevancia: c.score_relevancia,
  }));

  write(sseEncode("step", { label: "Generando análisis…", done: false }));
  write(sseEncode("fuentes", { fuentes: chunks }));

  let respuesta = "";
  let inputTokens = 0;
  let outputTokens = 0;

  try {
    for await (const part of streamLlm(model, contexto, input.query, input.history ?? [])) {
      if (part.text) {
        respuesta += part.text;
        write(sseEncode("token", { text: part.text }));
      }
      if (part.done) {
        inputTokens = part.inputTokens;
        outputTokens = part.outputTokens;
      }
    }
  } catch (err) {
    console.error("[consultar] LLM error:", err);
    write(sseEncode("error", { message: "Error al generar respuesta", code: "LLM_ERROR" }));
    return;
  }

  write(sseEncode("step", { label: "Generando análisis…", done: true }));

  const durationMs = Date.now() - startMs;
  const cost = estimatedCost(model, inputTokens, outputTokens);

  await Promise.all([
    persistConsulta({
      userId: input.userId,
      query: input.query,
      respuesta,
      fuentes,
      inputTokens,
      outputTokens,
      ragChunksCount: chunks.length,
      durationMs,
      model,
    }),
    recordUsage(input.userId, cost),
  ]);

  write(
    sseEncode("done", {
      respuesta,
      fuentes: chunks,
      model,
      inputTokens,
      outputTokens,
      estimatedCostUSD: cost,
    })
  );
}
