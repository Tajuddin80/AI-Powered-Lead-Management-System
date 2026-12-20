// Calls Gemini and turns the response, or the error, into an AnalysisOutcome.
import { ApiError, FinishReason, GoogleGenAI, ThinkingLevel, type GenerateContentResponse } from "@google/genai";
import { z } from "zod";
import type { AnalysisErrorCode } from "@/generated/prisma/enums";
import { buildUserPrompt, SYSTEM_PROMPT, type AnalysisInput } from "@/features/analysis/server/prompt";
import { getEnv } from "@/lib/env";

// What we ask Gemini to return. Max lengths match the database columns, so a
// valid result can always be saved.
export const aiResultSchema = z.object({
  category: z.enum(["HOT", "WARM", "COLD"]),
  summary: z.string().trim().min(1).max(1000),
  reason: z.string().trim().min(1).max(1000),
  recommendedAction: z.string().trim().min(1).max(500),
});

export type AiResult = z.infer<typeof aiResultSchema>;

export type AnalysisOutcome =
  | { ok: true; result: AiResult; inputTokens?: number; outputTokens?: number }
  | { ok: false; errorCode: AnalysisErrorCode; errorMessage: string };

const TIMEOUT_MS = 20_000;

let client: GoogleGenAI | undefined;

export async function analyzeWithGemini(input: AnalysisInput): Promise<AnalysisOutcome> {
  const { GEMINI_API_KEY, GEMINI_MODEL } = getEnv();
  if (!GEMINI_API_KEY) return failed("CONFIG_ERROR", "GEMINI_API_KEY is not set.");

  client ??= new GoogleGenAI({ apiKey: GEMINI_API_KEY });
  try {
    const response = await client.models.generateContent({
      model: GEMINI_MODEL,
      contents: buildUserPrompt(input),
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.2,
        maxOutputTokens: 1024,
        // Structured output: Gemini has to answer with JSON in this shape.
        responseMimeType: "application/json",
        responseJsonSchema: z.toJSONSchema(aiResultSchema),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        // The SDK retries 408, 429 and 5xx responses with exponential backoff.
        httpOptions: { timeout: TIMEOUT_MS, retryOptions: { attempts: 3, initialDelay: 1, maxDelay: 8 } },
      },
    });
    return readResponse(response);
  } catch (err) {
    return classifyError(err);
  }
}

export function readResponse(response: GenerateContentResponse): AnalysisOutcome {
  if (response.promptFeedback?.blockReason) {
    return failed("REFUSED", `Gemini blocked the request (${response.promptFeedback.blockReason}).`);
  }
  const finishReason = response.candidates?.[0]?.finishReason;
  if (finishReason === FinishReason.MAX_TOKENS) {
    return failed("TRUNCATED", "Gemini's answer was cut off before the JSON was complete.");
  }
  if (finishReason !== FinishReason.STOP) {
    return failed("REFUSED", `Gemini stopped without an answer (${finishReason ?? "no reason given"}).`);
  }

  let json: unknown;
  try {
    json = JSON.parse(response.text ?? "");
  } catch {
    return failed("SCHEMA_INVALID", "Gemini didn't return valid JSON.");
  }
  const parsed = aiResultSchema.safeParse(json);
  if (!parsed.success) return failed("SCHEMA_INVALID", "Gemini's JSON didn't match the expected format.");

  return {
    ok: true,
    result: parsed.data,
    inputTokens: response.usageMetadata?.promptTokenCount,
    outputTokens: response.usageMetadata?.candidatesTokenCount,
  };
}

// Our own short messages are stored, not the provider's raw error text.
export function classifyError(err: unknown): AnalysisOutcome {
  if (err instanceof ApiError) {
    if (err.status === 429) return failed("RATE_LIMITED", "Gemini's rate limit was reached. Try again in a minute.");
    if ([400, 401, 403, 404].includes(err.status)) {
      return failed("CONFIG_ERROR", `Gemini rejected the request (HTTP ${err.status}). Check GEMINI_API_KEY and GEMINI_MODEL.`);
    }
    return failed("PROVIDER_ERROR", `Gemini returned an error (HTTP ${err.status}).`);
  }
  if (err instanceof Error && err.name === "AbortError") {
    return failed("TIMEOUT", `Gemini didn't answer within ${TIMEOUT_MS / 1000} seconds.`);
  }
  return failed("PROVIDER_ERROR", "Couldn't reach Gemini.");
}

function failed(errorCode: AnalysisErrorCode, errorMessage: string): AnalysisOutcome {
  return { ok: false, errorCode, errorMessage };
}
