import { describe, expect, it } from "vitest";
import {
  canTransition,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_TRANSITIONS,
  LEAD_STATUSES,
} from "@/features/leads/status";

describe("lead status pipeline", () => {
  it("moves forward through the funnel one stage at a time", () => {
    expect(canTransition("NEW", "CONTACTED")).toBe(true);
    expect(canTransition("CONTACTED", "QUALIFIED")).toBe(true);
  });

  it("can close any open lead", () => {
    for (const from of ["NEW", "CONTACTED", "QUALIFIED"] as const) {
      expect(canTransition(from, "CLOSED")).toBe(true);
    }
  });

  it("requires contact before qualification", () => {
    expect(canTransition("NEW", "QUALIFIED")).toBe(false);
  });

  it("lets a qualified lead step back and a closed lead reopen as contacted", () => {
    expect(canTransition("QUALIFIED", "CONTACTED")).toBe(true);
    expect(canTransition("CLOSED", "CONTACTED")).toBe(true);
    expect(canTransition("CLOSED", "QUALIFIED")).toBe(false);
    expect(canTransition("CONTACTED", "NEW")).toBe(false);
  });

  it("treats keeping the same status as allowed (a no-op)", () => {
    for (const status of LEAD_STATUSES) {
      expect(canTransition(status, status)).toBe(true);
    }
  });

  it("defines a label and transitions for every status, without self-loops", () => {
    for (const status of LEAD_STATUSES) {
      expect(LEAD_STATUS_LABELS[status]).toBeTruthy();
      expect(LEAD_STATUS_TRANSITIONS[status].length).toBeGreaterThan(0);
      expect(LEAD_STATUS_TRANSITIONS[status]).not.toContain(status);
    }
  });
});
