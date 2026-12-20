import { AppError } from "@/lib/errors";

// Far more than a lead needs (the longest field is a 5,000 character message).
export const MAX_BODY_SIZE = 64 * 1024;

export async function readJsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_BODY_SIZE) {
    throw new AppError({ code: "PAYLOAD_TOO_LARGE", message: "The request body is too large (max 64 KB).", status: 413 });
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new AppError({ code: "INVALID_JSON", message: "The request body must be valid JSON.", status: 400 });
  }
}
