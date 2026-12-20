/**
 * API integration tests for /api/leads: calls the real route handlers, which
 * run validation, the lead service and the real database in DATABASE_URL.
 *
 * Safe to run repeatedly against a shared database: test leads use unique
 * `@test.local` emails and are deleted in afterAll. List tests scope
 * themselves with a per-test search token, so other rows never interfere.
 */
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, describe, expect, it, vi } from "vitest";
import * as leadsRoute from "@/app/api/leads/route";
import * as leadRoute from "@/app/api/leads/[id]/route";
import type { LeadDto, LeadListResult } from "@/features/leads/types";
import { getDb } from "@/lib/db";

// connection() only tells Next.js "don't prerender this; wait for a real
// request", and it throws outside a Next.js request scope. Here the handlers
// are called directly, so it's a no-op. The real runtime behaviour is covered
// by running the dev server.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));

const BASE_URL = "http://localhost/api/leads";

afterAll(async () => {
  await getDb().lead.deleteMany({
    where: { email: { contains: "@test.local", mode: "insensitive" } },
  });
  await getDb().$disconnect();
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface ApiResult<T> {
  status: number;
  body: { success: boolean; data: T; error: { code: string; message: string; retryable: boolean; details?: unknown } };
}

function request(method: string, url: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

const params = (id: string) => ({ params: Promise.resolve({ id }) });

async function read<T>(responsePromise: Promise<Response>): Promise<ApiResult<T>> {
  const response = await responsePromise;
  return { status: response.status, body: await response.json() };
}

const uniqueEmail = () => `${randomUUID()}@test.local`;

function leadInput(overrides: Record<string, unknown> = {}) {
  return {
    firstName: "Jane",
    lastName: "Doe",
    email: uniqueEmail(),
    phone: "+1 555 010 0199",
    company: "Acme Inc",
    message: "We want a demo for our 20-person sales team this quarter.",
    ...overrides,
  };
}

async function createLead(overrides: Record<string, unknown> = {}): Promise<LeadDto> {
  const res = await read<LeadDto>(leadsRoute.POST(request("POST", BASE_URL, leadInput(overrides))));
  expect(res.status).toBe(201);
  return res.body.data;
}

const getLead = (id: string) => read<LeadDto>(leadRoute.GET(request("GET", `${BASE_URL}/${id}`), params(id)));
const patchLead = (id: string, body: unknown) =>
  read<LeadDto>(leadRoute.PATCH(request("PATCH", `${BASE_URL}/${id}`, body), params(id)));
const deleteLead = (id: string) =>
  read<{ id: string }>(leadRoute.DELETE(request("DELETE", `${BASE_URL}/${id}`), params(id)));
const listLeads = (query: string) =>
  read<LeadListResult>(leadsRoute.GET(request("GET", `${BASE_URL}?${query}`)));

// ---------------------------------------------------------------------------
// POST /api/leads
// ---------------------------------------------------------------------------

describe("POST /api/leads", () => {
  it("creates a lead with status NEW and normalised fields", async () => {
    const email = uniqueEmail();
    const res = await read<LeadDto>(
      leadsRoute.POST(
        request("POST", BASE_URL, leadInput({ email: `  ${email.toUpperCase()} `, company: "", lastName: " Doe " })),
      ),
    );

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ email, company: null, lastName: "Doe", status: "NEW" });
    expect(res.body.data.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("returns 400 with one detail per invalid field", async () => {
    const res = await read(leadsRoute.POST(request("POST", BASE_URL, { email: "nope", phone: "x" })));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    const fields = (res.body.error.details as { field: string }[]).map((d) => d.field).sort();
    expect(fields).toEqual(["email", "firstName", "message", "phone"]);
  });

  it("rejects server-owned fields such as status", async () => {
    const res = await read(leadsRoute.POST(request("POST", BASE_URL, leadInput({ status: "CLOSED" }))));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 400 INVALID_JSON for a malformed body", async () => {
    const res = await read(leadsRoute.POST(request("POST", BASE_URL, "{oops")));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_JSON");
  });

  it("returns 409 when the email already exists, ignoring case and spaces", async () => {
    const existing = await createLead();

    const res = await read(
      leadsRoute.POST(request("POST", BASE_URL, leadInput({ email: ` ${existing.email.toUpperCase()}` }))),
    );

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EMAIL_ALREADY_EXISTS");
    expect(res.body.error.details).toEqual([{ field: "email", message: "A lead with this email already exists." }]);
  });
});

// ---------------------------------------------------------------------------
// GET /api/leads
// ---------------------------------------------------------------------------

describe("GET /api/leads", () => {
  it("searches, filters by status, pages newest-first and counts per status", async () => {
    const token = `tok${randomUUID().slice(0, 8)}`;
    const first = await createLead({ company: `Acme ${token}` });
    const second = await createLead({ company: `Beta ${token}` });
    const third = await createLead({ company: `Gamma ${token}` });
    await patchLead(first.id, { status: "CONTACTED" });

    const page1 = await listLeads(`q=${token}&pageSize=2&page=1`);
    expect(page1.status).toBe(200);
    expect(page1.body.data.items.map((l) => l.id)).toEqual([third.id, second.id]);
    expect(page1.body.data.pagination).toEqual({ page: 1, pageSize: 2, total: 3, totalPages: 2 });
    expect(page1.body.data.statusCounts).toEqual({ NEW: 2, CONTACTED: 1, QUALIFIED: 0, CLOSED: 0 });

    const page2 = await listLeads(`q=${token}&pageSize=2&page=2`);
    expect(page2.body.data.items.map((l) => l.id)).toEqual([first.id]);

    const contacted = await listLeads(`q=${token.toUpperCase()}&status=CONTACTED`);
    expect(contacted.body.data.items.map((l) => l.id)).toEqual([first.id]);
    // Counts ignore the status filter, so filter tabs can show every total.
    expect(contacted.body.data.statusCounts.NEW).toBe(2);
  });

  it("returns 400 for an invalid query", async () => {
    const res = await listLeads("pageSize=500&status=WON");

    expect(res.status).toBe(400);
    const fields = (res.body.error.details as { field: string }[]).map((d) => d.field).sort();
    expect(fields).toEqual(["pageSize", "status"]);
  });
});

// ---------------------------------------------------------------------------
// GET /api/leads/:id
// ---------------------------------------------------------------------------

describe("GET /api/leads/:id", () => {
  it("returns the lead", async () => {
    const lead = await createLead();

    const res = await getLead(lead.id);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(lead);
  });

  it("returns 404 for an unknown ID and 400 for a malformed one", async () => {
    expect((await getLead(randomUUID())).body.error.code).toBe("NOT_FOUND");
    const malformed = await getLead("not-a-uuid");
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.details).toEqual([{ field: "id", message: "Lead ID must be a valid UUID" }]);
  });
});

// ---------------------------------------------------------------------------
// PATCH /api/leads/:id
// ---------------------------------------------------------------------------

describe("PATCH /api/leads/:id", () => {
  it("updates the given fields, clears optional ones and leaves the rest unchanged", async () => {
    const lead = await createLead();

    const res = await patchLead(lead.id, { company: "", message: "Budget approved, wants pricing." });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      company: null,
      message: "Budget approved, wants pricing.",
      firstName: lead.firstName,
      phone: lead.phone,
    });
    expect(new Date(res.body.data.updatedAt) > new Date(lead.updatedAt)).toBe(true);
  });

  it("follows the status pipeline and explains which moves are allowed", async () => {
    const lead = await createLead();

    const skip = await patchLead(lead.id, { status: "QUALIFIED" });
    expect(skip.status).toBe(409);
    expect(skip.body.error.code).toBe("INVALID_STATUS_TRANSITION");
    expect(skip.body.error.details).toEqual({ from: "NEW", to: "QUALIFIED", allowed: ["CONTACTED", "CLOSED"] });

    expect((await patchLead(lead.id, { status: "CONTACTED" })).body.data.status).toBe("CONTACTED");
    expect((await patchLead(lead.id, { status: "QUALIFIED" })).body.data.status).toBe("QUALIFIED");
    expect((await patchLead(lead.id, { status: "CLOSED" })).body.data.status).toBe("CLOSED");
  });

  it("returns 409 when changing to another lead's email", async () => {
    const [a, b] = await Promise.all([createLead(), createLead()]);

    const res = await patchLead(b.id, { email: a.email });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EMAIL_ALREADY_EXISTS");
  });

  it("returns 400 for an empty patch and 404 for an unknown lead", async () => {
    const lead = await createLead();

    expect((await patchLead(lead.id, {})).status).toBe(400);
    expect((await patchLead(randomUUID(), { company: "X" })).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// DELETE /api/leads/:id
// ---------------------------------------------------------------------------

describe("DELETE /api/leads/:id", () => {
  it("deletes the lead; afterwards it is gone and a second delete returns 404", async () => {
    const lead = await createLead();

    const res = await deleteLead(lead.id);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ id: lead.id });

    expect((await getLead(lead.id)).status).toBe(404);
    expect((await deleteLead(lead.id)).status).toBe(404);
  });
});
