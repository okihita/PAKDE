import { describe, it, expect } from "vitest";
import { CAMPAIGN_STEPS, ACTIVE_CAMPAIGN_STEPS, campaignProgressKey, type ProgressCtx } from "./campaignQuests";
import { evaluateStep } from "./useCampaignProgress";

const baseCtx = (over: Partial<ProgressCtx> = {}): ProgressCtx => ({
  coopId: "coop-1",
  memberCount: 5,
  baselineMembers: 5,
  baselineJournal: 0,
  baselineSavings: 0,
  countSales: async () => 0,
  countJournalEntries: async () => 0,
  countSavingsDeposits: async () => 0,
  hasSeenAlert: false,
  xp: 12,
  currentTier: 2,
  goalTier: 4,
  ...over,
});

describe("campaignQuests data model", () => {
  it("orders steps with welcome first and register_member second", () => {
    expect(CAMPAIGN_STEPS[0].id).toBe("welcome");
    expect(CAMPAIGN_STEPS[1].id).toBe("register_member");
  });

  it("exposes only welcome + register_member as active in Phase 2", () => {
    expect(ACTIVE_CAMPAIGN_STEPS.map((s) => s.id)).toEqual(["welcome", "register_member"]);
  });

  it("keeps later steps defined but hidden until Phase 3 widens the gate", () => {
    const hidden = CAMPAIGN_STEPS.filter((s) => s.hidden).map((s) => s.id);
    expect(hidden).toEqual(["first_sale", "record_books", "collect_savings", "read_alert", "reach_goal"]);
  });
});

describe("register_member completion (real DB read)", () => {
  it("is NOT done when member count equals the baseline", async () => {
    const step = CAMPAIGN_STEPS[1];
    expect(await evaluateStep(step, baseCtx({ memberCount: 5, baselineMembers: 5 }))).toBe(false);
  });

  it("flips to done only when a NEW member exceeds the baseline", async () => {
    const step = CAMPAIGN_STEPS[1];
    expect(await evaluateStep(step, baseCtx({ memberCount: 6, baselineMembers: 5 }))).toBe(true);
  });

  it("is robust to pre-seeded data via the baseline, not raw count", async () => {
    const step = CAMPAIGN_STEPS[1];
    // 100 pre-seeded members but baseline also 100 → no NEW member yet.
    expect(await evaluateStep(step, baseCtx({ memberCount: 100, baselineMembers: 100 }))).toBe(false);
    expect(await evaluateStep(step, baseCtx({ memberCount: 101, baselineMembers: 100 }))).toBe(true);
  });
});

describe("campaignProgressKey", () => {
  it("namespaces the progress payload by coop id", () => {
    expect(campaignProgressKey("abc")).toBe("pakde-campaign-progress:abc");
  });
});
