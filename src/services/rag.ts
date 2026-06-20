import { env } from "../env.js";
import type { RagChunk } from "../lib/models.js";

export async function ragSearch(
  query: string,
  options: { top_k?: number; min_score?: number } = {}
): Promise<RagChunk[]> {
  const response = await fetch(`${env.ragUrl}/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, top_k: options.top_k ?? 10, min_score: options.min_score ?? 0 }),
  });
  if (!response.ok) throw new Error("RAG server error");
  const data = (await response.json()) as { results: RagChunk[] };
  return data.results ?? [];
}

export async function ragHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${env.ragUrl}/health`);
    return res.ok;
  } catch {
    return false;
  }
}

export async function searchLegalProfiles(query: string): Promise<{ area: string; title: string; excerpt: string }[]> {
  try {
    const response = await fetch(`${env.ragUrl}/profiles/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, top_k: 3 }),
    });
    if (!response.ok) return [];
    const data = (await response.json()) as { results: { area: string; title: string; excerpt: string }[] };
    return data.results ?? [];
  } catch {
    return [];
  }
}

export function buildContexto(chunks: RagChunk[], perfiles: { area: string; title: string; excerpt: string }[]): string {
  const perfilesPrefix =
    perfiles.length > 0
      ? "MARCO NORMATIVO Y DOCTRINA (referencia — verificar vigencia en InfoLEG antes de citar):\n\n" +
        perfiles.map((r) => `[${r.area}] ${r.title}:\n${r.excerpt}`).join("\n\n") +
        "\n\n---\n\n"
      : "";

  const contexto =
    perfilesPrefix +
    chunks
      .map((c, i) => {
        const raw = c as RagChunk & { source?: string; doc_id?: string };
        const tribunal = c.tribunal || "";
        const caratula = c.caratula ?? "N/D";
        const year = c.year ?? "s/f";
        const source = c.source_file || raw.source || "";
        const header = tribunal ? `[FALLO ${i + 1}] ${tribunal} (${year})` : `[FALLO ${i + 1}] (${year})`;
        const saijUrl =
          source.startsWith("saij") && caratula !== "N/D"
            ? `https://www.saij.gob.ar/buscar/#q=${encodeURIComponent(caratula)}`
            : null;
        const linkLine = saijUrl ? `\nBuscar en SAIJ: ${saijUrl}` : "";
        return `${header}\nCarátula: ${caratula}${linkLine}\n${c.text}`;
      })
      .join("\n\n---\n\n");

  return contexto;
}
