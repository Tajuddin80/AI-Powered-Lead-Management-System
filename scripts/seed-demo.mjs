#!/usr/bin/env node
/**
 * Adds fictional demo leads through the public API, so the dashboard has
 * something to show. The app must be running (npm run dev).
 *
 *   npm run seed:demo                      # uses http://localhost:3000
 *   APP_URL=https://… npm run seed:demo    # any other deployment
 *
 * Safe to re-run: leads whose email already exists are skipped. All emails
 * use the reserved example.com domain.
 */
const APP_URL = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** `path` is the sequence of status changes to apply after creation (pipeline rules apply). */
const DEMO_LEADS = [
  {
    lead: {
      firstName: "Priya",
      lastName: "Sharma",
      email: "priya.sharma@example.com",
      phone: "+44 20 7946 0958",
      company: "Northwind Logistics",
      message:
        "We're replacing spreadsheets for a 40-person sales team. Budget is approved for Q1 and we'd like a demo next week.",
    },
    path: ["CONTACTED", "QUALIFIED"],
  },
  {
    lead: {
      firstName: "Marcus",
      lastName: "Chen",
      email: "marcus.chen@example.com",
      phone: "+1 (415) 555-0142",
      company: "Brightline Dental",
      message: "Do you integrate with HubSpot? We run three clinics and get about 150 enquiries a month.",
    },
    path: ["CONTACTED"],
  },
  {
    lead: {
      firstName: "Sofia",
      lastName: "Alvarez",
      email: "sofia.alvarez@example.com",
      message: "Just browsing pricing for a small side project, nothing urgent.",
    },
    path: [],
  },
  {
    lead: {
      firstName: "Daniel",
      lastName: "Okafor",
      email: "daniel.okafor@example.com",
      phone: "+234 1 555 0187",
      company: "Kestrel Manufacturing",
      message: "We need lead routing for 5 regional reps. Can you send pricing and an implementation timeline?",
    },
    path: [],
  },
  {
    lead: {
      firstName: "Emma",
      lastName: "Lindqvist",
      email: "emma.lindqvist@example.com",
      company: "Fjord Analytics",
      message: "Thanks for the call. We've decided to go with another vendor this year.",
    },
    path: ["CONTACTED", "CLOSED"],
  },
  {
    lead: {
      firstName: "Rahul",
      lastName: "Verma",
      email: "rahul.verma@example.com",
      phone: "+91 22 5550 1234",
      company: "Sunrise Realty",
      message: "Looking for automated follow-ups on property enquiries, roughly 200 leads per month.",
    },
    path: ["CONTACTED"],
  },
  {
    lead: {
      firstName: "Hannah",
      lastName: "Wright",
      email: "hannah.wright@example.com",
      company: "Oakridge Accounting",
      message: "Interested in a 14-day trial for our team of 8 before tax season.",
    },
    path: [],
  },
  {
    lead: {
      firstName: "Tomás",
      lastName: "Silva",
      email: "tomas.silva@example.com",
      company: "Atlas Fitness",
      message: "Partnership opportunity: could we talk about reselling to our franchise network?",
    },
    path: [],
  },
];

async function api(method, path, body) {
  const response = await fetch(`${APP_URL}${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json().catch(() => null);
  return { status: response.status, json };
}

async function main() {
  const health = await api("GET", "/api/health").catch(() => null);
  if (health?.status !== 200) {
    console.error(`The app isn't reachable or healthy at ${APP_URL}. Start it with "npm run dev" first.`);
    process.exit(1);
  }

  let created = 0;
  let skipped = 0;
  for (const { lead, path } of DEMO_LEADS) {
    const result = await api("POST", "/api/leads", lead);
    if (result.status === 409) {
      skipped++;
      continue;
    }
    if (result.status !== 201) {
      console.error(`Failed to create ${lead.email}: HTTP ${result.status}`, result.json?.error ?? "");
      process.exit(1);
    }
    for (const status of path) {
      const moved = await api("PATCH", `/api/leads/${result.json.data.id}`, { status });
      if (moved.status !== 200) {
        console.error(`Failed to move ${lead.email} to ${status}: HTTP ${moved.status}`, moved.json?.error ?? "");
        process.exit(1);
      }
    }
    created++;
  }
  console.log(`Demo leads: ${created} created, ${skipped} already existed.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
