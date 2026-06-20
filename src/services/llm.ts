import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../env.js";
import { SYSTEM_PROMPT } from "../lib/system-prompt.js";
import type { ConversationMessage } from "../lib/models.js";
import { getProveedor } from "../lib/models.js";

export interface StreamYield {
  text: string;
  inputTokens: number;
  outputTokens: number;
  done: boolean;
}

function currentTurn(contexto: string, query: string): string {
  return `FALLOS RELEVANTES:\n\n${contexto}\n\n---\n\nPREGUNTA: ${query}`;
}

export async function* streamLlm(
  model: string,
  contexto: string,
  query: string,
  history: ConversationMessage[] = []
): AsyncGenerator<StreamYield> {
  const turn = currentTurn(contexto, query);
  if (getProveedor(model) === "anthropic") {
    yield* streamAnthropic(model, turn, history);
  } else {
    yield* streamGemini(model, turn, history);
  }
}

async function* streamAnthropic(
  model: string,
  turn: string,
  history: ConversationMessage[]
): AsyncGenerator<StreamYield> {
  const anthropic = new Anthropic({ apiKey: env.anthropicKey });
  const stream = anthropic.messages.stream({
    model,
    max_tokens: 4000,
    system: SYSTEM_PROMPT,
    messages: [
      ...history.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
      { role: "user", content: turn },
    ],
  });

  let inputTokens = 0;
  let outputTokens = 0;

  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      yield { text: event.delta.text, inputTokens, outputTokens, done: false };
    }
    if (event.type === "message_start" && event.message.usage) {
      inputTokens = event.message.usage.input_tokens ?? inputTokens;
    }
    if (event.type === "message_delta" && event.usage) {
      outputTokens = event.usage.output_tokens ?? outputTokens;
    }
  }

  const final = await stream.finalMessage();
  inputTokens = final.usage.input_tokens;
  outputTokens = final.usage.output_tokens;
  yield { text: "", inputTokens, outputTokens, done: true };
}

async function* streamGemini(
  model: string,
  turn: string,
  history: ConversationMessage[]
): AsyncGenerator<StreamYield> {
  const genai = new GoogleGenerativeAI(env.geminiKey);
  const geminiModel = genai.getGenerativeModel({ model, systemInstruction: SYSTEM_PROMPT });

  let inputTokens = 0;
  let outputTokens = 0;

  if (history.length > 0) {
    const chat = geminiModel.startChat({
      history: history.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
    });
    const result = await chat.sendMessageStream(turn);
    for await (const chunk of result.stream) {
      const text = chunk.text();
      if (text) yield { text, inputTokens, outputTokens, done: false };
    }
    const response = await result.response;
    const usage = response.usageMetadata;
    inputTokens = usage?.promptTokenCount ?? 0;
    outputTokens = usage?.candidatesTokenCount ?? 0;
  } else {
    const result = await geminiModel.generateContentStream(turn);
    for await (const chunk of result.stream) {
      const text = chunk.text();
      if (text) yield { text, inputTokens, outputTokens, done: false };
    }
    const response = await result.response;
    const usage = response.usageMetadata;
    inputTokens = usage?.promptTokenCount ?? 0;
    outputTokens = usage?.candidatesTokenCount ?? 0;
  }

  yield { text: "", inputTokens, outputTokens, done: true };
}
