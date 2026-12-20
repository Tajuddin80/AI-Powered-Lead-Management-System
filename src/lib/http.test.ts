import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import { MAX_BODY_SIZE, readJsonBody } from "@/lib/http";

function post(body: string) {
  return new Request("http://localhost/api/test", { method: "POST", body });
}

async function errorFrom(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (err) {
    return err as AppError;
  }
  throw new Error("expected readJsonBody to throw");
}

describe("readJsonBody", () => {
  it("parses a JSON body", async () => {
    await expect(readJsonBody(post('{"firstName":"Jane"}'))).resolves.toEqual({ firstName: "Jane" });
  });

  it("rejects malformed JSON with 400 INVALID_JSON", async () => {
    const err = await errorFrom(readJsonBody(post("{not json")));
    expect([err.status, err.code]).toEqual([400, "INVALID_JSON"]);
  });

  it("rejects a body over the size limit with 413", async () => {
    const big = JSON.stringify({ message: "x".repeat(MAX_BODY_SIZE) });
    const err = await errorFrom(readJsonBody(post(big)));
    expect([err.status, err.code]).toEqual([413, "PAYLOAD_TOO_LARGE"]);
  });
});
