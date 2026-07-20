// ── Easy-campaign step engine (Phase 2 of docs/easy-campaign-prd.md) ──
//
// A tiny, data-driven ordered quest list. No new store, DB, or router — every
// completion check is a pure read against the active coop (or a localStorage
// flag for the dialogue-only `welcome` step).
//
// Phase 2 wires steps `welcome` and `register_member` only. The remaining steps
// (3–7) are defined here so Phase 3 can switch them on without reshaping this
// file, but they are marked `hidden: true` and the progress hook skips them
// until the campaign gate widens (Phase 3). This keeps Phase 2's foundation
// strictly additive and testable on its own.

import type { TabId } from "@/features/System/moduleUnlock";

/** Real, read-only context the step checks run against. */
export interface CampaignCtx {
  /** Active coop id (for namespaced localStorage / DB scoping). */
  coopId: string;
  /** Live member count from `getCoopMemberCount()`. */
  memberCount: number;
  /** Baseline member count captured at seed/first-run (Phase 2 baseline). */
  baselineMembers: number;
  /** Baseline journal-entry count captured at seed time (Phase 3). */
  baselineJournal: number;
  /** Baseline savings-deposit count captured at seed time (Phase 3). */
  baselineSavings: number;
  /** Lazy DB helpers — injected so checks stay pure/testable. */
  countSales: () => Promise<number>;
  countJournalEntries: () => Promise<number>;
  countSavingsDeposits: () => Promise<number>;
  /** True once the EWS/health view has been opened (localStorage flag). */
  hasSeenAlert: boolean;
  /** Current progression xp (drives the `reach_goal` step in Phase 3). */
  xp: number;
  /** Current level tier (drives `reach_goal` win state in Phase 3). */
  currentTier: number;
  /** Goal tier for the easy campaign (currentTier + 2 at entry). */
  goalTier: number;
}

/** Context the progress hook builds (CampaignCtx + live coop id). */
export interface ProgressCtx extends CampaignCtx {
  coopId: string;
}

export interface CampaignStep {
  /** Stable key, used in localStorage progress + i18n. */
  id: string;
  act: 1 | 2 | 3;
  /** i18n key suffix → `campaign.steps.<id>.title`. */
  titleKey: string;
  /** i18n key suffix → `campaign.steps.<id>.hint`. */
  hintKey: string;
  /** i18n key suffix → `campaign.steps.<id>.narration` (Elder beat). */
  narrationKey: string;
  /** Real completion check. Pure read. */
  isDone: (ctx: CampaignCtx) => boolean | Promise<boolean>;
  /** Tab to deep-link to when the player clicks the step. */
  target: TabId;
  /** Expected XP from doing this (display hint only, no enforcement). */
  xpHint: number;
  /**
   * Hidden steps are not yet active in this phase. The progress hook skips them
   * (does not count them toward the active step or completion). Phase 3 flips
   * these on by widening `campaignGate` and setting `hidden: false`.
   */
  hidden?: boolean;
}

/**
 * The canonical pemula easy-campaign steps, in order.
 * Phase 2 = `welcome` + `register_member`. Steps 3–7 are defined but hidden.
 */
export const CAMPAIGN_STEPS: readonly CampaignStep[] = [
  {
    id: "welcome",
    act: 1,
    titleKey: "welcome.title",
    hintKey: "welcome.hint",
    narrationKey: "welcome.narration",
    // `welcome` completes when the player has seen the Act-I narration beat.
    // The progress hook marks it done once the active narration is acknowledged.
    isDone: (_ctx) => false, // completed via markNarrationSeen() in the hook, not a DB read
    target: "home",
    xpHint: 0,
  },
  {
    id: "register_member",
    act: 2,
    titleKey: "register_member.title",
    hintKey: "register_member.hint",
    narrationKey: "register_member.narration",
    // A NEW member must exist beyond the captured baseline.
    isDone: (ctx) => ctx.memberCount > ctx.baselineMembers,
    target: "anggota",
    xpHint: 5,
  },
  // ── Phase 3 steps (defined, hidden until the gate widens) ──
  {
    id: "first_sale",
    act: 2,
    titleKey: "first_sale.title",
    hintKey: "first_sale.hint",
    narrationKey: "first_sale.narration",
    isDone: (ctx) => ctx.countSales().then((n) => n >= 1),
    target: "sales",
    xpHint: 3,
    hidden: true,
  },
  {
    id: "record_books",
    act: 2,
    titleKey: "record_books.title",
    hintKey: "record_books.hint",
    narrationKey: "record_books.narration",
    isDone: (ctx) => ctx.countJournalEntries().then((n) => n > ctx.baselineJournal),
    target: "accounting",
    xpHint: 3,
    hidden: true,
  },
  {
    id: "collect_savings",
    act: 2,
    titleKey: "collect_savings.title",
    hintKey: "collect_savings.hint",
    narrationKey: "collect_savings.narration",
    isDone: (ctx) => ctx.countSavingsDeposits().then((n) => n > ctx.baselineSavings),
    target: "anggota",
    xpHint: 3,
    hidden: true,
  },
  {
    id: "read_alert",
    act: 2,
    titleKey: "read_alert.title",
    hintKey: "read_alert.hint",
    narrationKey: "read_alert.narration",
    isDone: (ctx) => ctx.hasSeenAlert,
    target: "home",
    xpHint: 1,
    hidden: true,
  },
  {
    id: "reach_goal",
    act: 3,
    titleKey: "reach_goal.title",
    hintKey: "reach_goal.hint",
    narrationKey: "reach_goal.narration",
    isDone: (ctx) => ctx.currentTier >= ctx.goalTier,
    target: "home",
    xpHint: 5,
    hidden: true,
  },
] as const;

/** Steps that are active in the current phase (not hidden). */
export const ACTIVE_CAMPAIGN_STEPS: readonly CampaignStep[] = CAMPAIGN_STEPS.filter((s) => !s.hidden);

/** localStorage key for the campaign progress payload, namespaced by coop id. */
export function campaignProgressKey(coopId: string): string {
  return `pakde-campaign-progress:${coopId}`;
}
