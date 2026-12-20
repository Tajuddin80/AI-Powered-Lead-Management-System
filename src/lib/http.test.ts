import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import { MAX_JSON_BODY_BYTES, readJsonBody } from "@/lib/http";

function post(body: string, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/test", { method: "POST", body, headers });
}

async function rejectionOf(promise: Promise<unknown>): Promise<AppError> {
  const err = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(err instanceof AppError)) throw new Error("expected an AppError");
  return err;
}

describe("readJsonBody", () => {
  it("parses a JSON body", async () => {
    await expect(readJsonBody(post('{"firstName":"Jane"}'))).resolves.toEqual({ firstName: "Jane" });
  });

  it("rejects malformed JSON with 400 INVALID_JSON", async () => {
    const err = await rejectionOf(readJsonBody(post("{not json")));
    expect([err.status, err.code]).toEqual([400, "INVALID_JSON"]);
  });

  it("rejects a body whose declared size is too large, before reading it", async () => {
    const err = await rejectionOf(
      readJsonBody(post("{}", { "content-length": String(MAX_JSON_BODY_BYTES + 1) })),
    );
    expect([err.status, err.code]).toEqual([413, "PAYLOAD_TOO_LARGE"]);
  });

  it("rejects an oversized body even without a content-length header", async () => {
    const big = JSON.stringify({ message: "x".repeat(MAX_JSON_BODY_BYTES) });
    const err = await rejectionOf(readJsonBody(post(big)));
    expect(err.code).toBe("PAYLOAD_TOO_LARGE");
  });
});
