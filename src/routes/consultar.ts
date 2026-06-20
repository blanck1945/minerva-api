import { Hono } from "hono";
import { z } from "zod";
import { authMiddleware, getUser } from "../middleware/auth.js";
import { runConsultarStream } from "../services/consultar.js";
import { sseComment } from "../lib/sse.js";

const consultaSchema = z.object({
  query: z.string().min(1),
  top_k: z.number().int().min(1).max(50).optional(),
  min_score: z.number().min(0).max(10).optional(),
  model: z.string().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .optional(),
});

export const consultarRoutes = new Hono();

consultarRoutes.use("*", authMiddleware);

consultarRoutes.post("/consultar/stream", async (c) => {
  const body = consultaSchema.parse(await c.req.json());
  const user = getUser(c);
  const bearer = c.req.header("Authorization") ?? undefined;

  return new Response(
    new ReadableStream({
      async start(controller) {
        const enc = new TextEncoder();
        const write = (chunk: string) => controller.enqueue(enc.encode(chunk));
        const heartbeat = setInterval(() => write(sseComment("ping")), 15000);
        try {
          await runConsultarStream(
            {
              userId: user.userId,
              query: body.query,
              model: body.model,
              top_k: body.top_k,
              min_score: body.min_score,
              history: body.history,
              bearerToken: bearer,
            },
            write
          );
        } catch (err) {
          console.error(err);
          write(`event: error\ndata: ${JSON.stringify({ message: "Error interno", code: "INTERNAL" })}\n\n`);
        } finally {
          clearInterval(heartbeat);
          controller.close();
        }
      },
    }),
    {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    }
  );
});
