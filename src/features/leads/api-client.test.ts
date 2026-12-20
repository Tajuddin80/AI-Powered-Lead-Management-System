import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, leadsApi } from "@/features/leads/api-client";

afterEach(() => {
  vi.unstubAllGlobals();
});

function respondWith(status: number, body: unknown) {
  const fetchMock = vi.fn(async () =>
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function rejectionOf(promise: Promise<unknown>): Promise<ApiError> {
  const err = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(err instanceof ApiError)) throw new Error("expected an ApiError");
  return err;
}

describe("leadsApi", () => {
  it("unwraps the success envelope and builds the query string", async () => {
    const fetchMock = respondWith(200, { success: true, data: { items: [] } });

    await expect(leadsApi.list({ status: "NEW", q: "acme", page: 2, pageSize: 10 })).resolves.toEqual({ items: [] });
    expect(fetchMock).toHaveBeenCalledWith("/api/leads?status=NEW&q=acme&page=2&pageSize=10", expect.anything());
  });

  it("turns an error envelope into an ApiError with per-field messages", async () => {
    respondWith(409, {
      success: false,
      error: {
        code: "EMAIL_ALREADY_EXISTS",
        message: "A lead with this email already exists.",
        retryable: false,
        details: [{ field: "email", message: "A lead with this email already exists." }],
      },
    });

    const err = await rejectionOf(leadsApi.create({ firstName: "J", lastName: "", email: "j@x.com", phone: "", company: "", message: "m" }));

    expect([err.status, err.code, err.retryable]).toEqual([409, "EMAIL_ALREADY_EXISTS", false]);
    expect(err.fieldErrors()).toEqual({ email: "A lead with this email already exists." });
  });

  it("reports a network failure as a retryable NETWORK_ERROR", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));

    const err = await rejectionOf(leadsApi.get("abc"));

    expect([err.code, err.retryable]).toEqual(["NETWORK_ERROR", true]);
  });

  it("treats a non-JSON server error (e.g. a proxy's 502 page) as retryable", async () => {
    respondWith(502, "<html>Bad gateway</html>");

    const err = await rejectionOf(leadsApi.get("abc"));

    expect([err.status, err.code, err.retryable]).toEqual([502, "UNKNOWN_ERROR", true]);
    expect(err.message).toBe("Request failed (HTTP 502).");
  });
});
