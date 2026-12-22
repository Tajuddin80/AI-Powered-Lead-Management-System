import { afterEach, describe, expect, it, vi } from "vitest";
import { HubSpotError, contactProperties, syncHubSpotContact } from "@/features/integrations/server/hubspot";

vi.mock("@/lib/env", () => ({ getEnv: () => ({ HUBSPOT_ACCESS_TOKEN: "test-token" }) }));

const input = {
  firstName: "Jane",
  lastName: null,
  email: "jane@example.com",
  phone: null,
  company: "Acme",
};

afterEach(() => vi.unstubAllGlobals());

describe("contactProperties", () => {
  it("maps only standard contact fields and clears optional values", () => {
    expect(contactProperties(input)).toEqual({
      email: "jane@example.com",
      firstname: "Jane",
      lastname: "",
      phone: "",
      company: "Acme",
    });
  });
});

describe("syncHubSpotContact", () => {
  it("finds an existing contact by email and updates it", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(200, { results: [{ id: "42" }] }))
      .mockResolvedValueOnce(jsonResponse(200, { id: "42" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(syncHubSpotContact(input)).resolves.toEqual({ externalId: "42", operation: "UPDATED", httpStatus: 200 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.hubapi.com/crm/v3/objects/contacts/search");
    expect(fetchMock.mock.calls[1][0]).toBe("https://api.hubapi.com/crm/v3/objects/contacts/42");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ properties: contactProperties(input) });
  });

  it("creates a contact when the email is not found", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(200, { results: [] }))
      .mockResolvedValueOnce(jsonResponse(201, { id: "99" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(syncHubSpotContact(input)).resolves.toEqual({ externalId: "99", operation: "CREATED", httpStatus: 201 });
  });

  it("updates directly when an external ID is already known", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(200, { id: "42" }));
    vi.stubGlobal("fetch", fetchMock);

    await syncHubSpotContact(input, "42");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.hubapi.com/crm/v3/objects/contacts/42");
  });

  it("turns provider statuses into safe, retry-aware errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(jsonResponse(429, { message: "account detail" })));

    const error = await syncHubSpotContact(input).catch((err) => err);
    expect(error).toBeInstanceOf(HubSpotError);
    expect(error).toMatchObject({ code: "RATE_LIMITED", retryable: true, httpStatus: 429 });
    expect(error.message).not.toContain("account detail");
  });
});

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
