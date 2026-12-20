import { AppError } from "@/lib/errors";

/** Lead payloads are a few KB at most (the longest field is a 5,000-character message). */
export const MAX_JSON_BODY_BYTES = 64 * 1024;

/**
 * Reads and parses a JSON request body.
 * Throws 413 PAYLOAD_TOO_LARGE or 400 INVALID_JSON as AppErrors. Schema
 * validation is left to the caller.
 */
export async function readJsonBody(request: Request): Promise<unknown> {
  // Reject early when the client declares an oversized body...
  const declaredLength = Number(request.headers.get("content-length"));
  if (declaredLength > MAX_JSON_BODY_BYTES) {
    throw payloadTooLarge();
  }

  const text = await request.text();
  // ...and check again after reading, because the header can be absent
  // (chunked uploads) or wrong.
  if (new TextEncoder().encode(text).byteLength > MAX_JSON_BODY_BYTES) {
    throw payloadTooLarge();
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new AppError({
      code: "INVALID_JSON",
      message: "The request body must be valid JSON.",
      status: 400,
    });
  }
}

function payloadTooLarge(): AppError {
  return new AppError({
    code: "PAYLOAD_TOO_LARGE",
    message: `The request body must be ${MAX_JSON_BODY_BYTES / 1024} KB or smaller.`,
    status: 413,
  });
}
