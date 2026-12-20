import { ApiError, FinishReason, GenerateContentResponse } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import { analyzeWithGemini, classifyError, readResponse } from "@/features/analysis/server/gemini";

vi.mock("@/lib/env", () => ({ getEnv: () => ({ GEMINI_API_KEY: undefined, GEMINI_MODEL: "test-model" }) }));

const validResult = {
  category: "HOT",
  summary: "Sales team of 40 wants a demo next week.",
  reason: "Budget approved and a clear timeline.",
  recommendedAction: "Book the demo for next week.",
};

function response(text: string, finishReason = FinishReason.STOP) {
  return Object.assign(new GenerateContentResponse(), {
    candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason }],
    usageMetadata: { promptTokenCount: 180, candidatesTokenCount: 70 },
  });
}

describe("readResponse", () => {
  it("returns the parsed result and token usage", () => {
    expect(readResponse(response(JSON.stringify(validResult)))).toEqual({
      ok: true,
      result: validResult,
      inputTokens: 180,
      outputTokens: 70,
    });
  });

  it("rejects text that isn't JSON", () => {
    expect(readResponse(response("Sure! The lead is HOT."))).toMatchObject({ ok: false, errorCode: "SCHEMA_INVALID" });
  });

  it("rejects JSON in the wrong shape", () => {
    const wrong = JSON.stringify({ ...validResult, category: "VERY_HOT" });
    expect(readResponse(response(wrong))).toMatchObject({ ok: false, errorCode: "SCHEMA_INVALID" });
  });

  it("reports an answer cut off by the token limit as TRUNCATED", () => {
    expect(readResponse(response('{"category":"HO', FinishReason.MAX_TOKENS))).toMatchObject({
      ok: false,
      errorCode: "TRUNCATED",
    });
  });

  it("reports a safety stop or a blocked prompt as REFUSED", () => {
    expect(readResponse(response("", FinishReason.SAFETY))).toMatchObject({ ok: false, errorCode: "REFUSED" });

    const blocked = Object.assign(new GenerateContentResponse(), { promptFeedback: { blockReason: "SAFETY" } });
    expect(readResponse(blocked)).toMatchObject({ ok: false, errorCode: "REFUSED" });
  });
});

describe("classifyError", () => {
  it.each([
    [429, "RATE_LIMITED"],
    [400, "CONFIG_ERROR"], // e.g. "API key not valid"
    [403, "CONFIG_ERROR"],
    [404, "CONFIG_ERROR"], // unknown model
    [500, "PROVIDER_ERROR"],
    [504, "PROVIDER_ERROR"],
  ])("maps HTTP %i to %s", (status, errorCode) => {
    expect(classifyError(new ApiError({ message: "error", status }))).toMatchObject({ ok: false, errorCode });
  });

  it("maps our request timeout to TIMEOUT and network failures to PROVIDER_ERROR", () => {
    expect(classifyError(new DOMException("This operation was aborted", "AbortError"))).toMatchObject({
      errorCode: "TIMEOUT",
    });
    expect(classifyError(new TypeError("fetch failed"))).toMatchObject({ errorCode: "PROVIDER_ERROR" });
  });

  it("never stores the provider's raw error text", () => {
    const outcome = classifyError(new ApiError({ message: "internal details: project 12345", status: 500 }));
    expect(JSON.stringify(outcome)).not.toContain("12345");
  });
});

describe("analyzeWithGemini", () => {
  it("fails with CONFIG_ERROR when no API key is set, without calling Gemini", async () => {
    const outcome = await analyzeWithGemini({ company: null, emailDomain: "x.com", phoneProvided: false, message: "Hi" });
    expect(outcome).toMatchObject({ ok: false, errorCode: "CONFIG_ERROR" });
  });
});
