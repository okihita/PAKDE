// ── Easy-campaign progress hook (Phase 2 of docs/easy-campaign-prd.md) ──
//
// Loads/persists campaign progress to `localStorage[campaignProgressKey(coopId)]`,
// captures the baseline member count at first run, and re-checks the active step
// when the member list changes (memberEvents) or the tab regains focus. No
// polling, no new store — pure localStorage + existing event signals.

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ACTIVE_CAMPAIGN_STEPS,
  CAMPAIGN_STEPS,
  campaignProgressKey,
  type CampaignStep,
  type ProgressCtx,
} from "./campaignQuests";
import { getCoopMemberCount } from "@/hooks/useMembers";
import { onMembersChanged } from "@/lib/memberEvents";
import { getActiveCoopId } from "@/db/active-coop";

interface ProgressPayload {
  /** Step ids the player has fully completed (including `welcome`). */
  completedIds: string[];
  /** Index into CAMPAIGN_STEPS of the current active step. */
  stepIdx: number;
  /** Baseline member count captured at first run (so "NEW member" is robust). */
  baselineMembers: number;
  /** Index of the step whose Elder narration the player has acknowledged. */
  narrationSeenStep: number;
  /**
   * Index of the step whose narration has been *presented* (shown to the user).
   * Drives replay prevention: once a step's narration has been viewed, returning
   * to Home shows the scene instead of replaying it. Distinct from
   * `narrationSeenStep`, which tracks acknowledgement for the advance guard.
   */
  presentedNarrationStep: number;
}

const DEFAULT_PROGRESS: ProgressPayload = {
  completedIds: [],
  stepIdx: 0,
  baselineMembers: -1, // captured lazily on first mount
  narrationSeenStep: -1,
  presentedNarrationStep: -1,
};

function loadProgress(coopId: string): ProgressPayload {
  try {
    const raw = localStorage.getItem(campaignProgressKey(coopId));
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<ProgressPayload>;
    return {
      completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
      stepIdx: typeof parsed.stepIdx === "number" ? parsed.stepIdx : 0,
      baselineMembers: typeof parsed.baselineMembers === "number" ? parsed.baselineMembers : -1,
      narrationSeenStep: typeof parsed.narrationSeenStep === "number" ? parsed.narrationSeenStep : -1,
      presentedNarrationStep: typeof parsed.presentedNarrationStep === "number" ? parsed.presentedNarrationStep : -1,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

/** Pure-ish re-check used by tests and the hook: given a ctx, what's done now? */
export async function evaluateStep(step: CampaignStep, ctx: ProgressCtx): Promise<boolean> {
  return step.isDone(ctx);
}

/** Minimal ctx shape the hook builds for the checks (extends CampaignCtx). */
export interface CampaignProgress {
  /** The active (current) step, or null when all steps are complete. */
  activeStep: CampaignStep | null;
  /** Ordered list of completed step ids (for the checklist UI). */
  completedIds: string[];
  /** The full active step list (non-hidden) for rendering. */
  steps: readonly CampaignStep[];
  /** 0..1 fraction of active steps completed. */
  progress: number;
  /** True when the active step's narration has been presented (replay guard). */
  narrationSeen: boolean;
  /** True when the active step's narration has been acknowledged (advance guard). */
  acknowledged: boolean;
  /** Acknowledge the active step's Elder narration (completes `welcome`). */
  markNarrationSeen: () => void;
  /** Advance past the active step once it is done. */
  advance: () => void;
  /** Manually re-evaluate the active step (e.g. after a member change). */
  recheck: () => Promise<void>;
  /** Whether the current coop is the guided easy campaign. */
  isEasyCampaign: boolean;
}

const SEEN_ALERT_KEY = "pakde-campaign-seen-alert";

/**
 * Hook driving the easy-campaign step engine for the active coop.
 * Returns null-ish safe values when not in an easy campaign (callers should
 * skip rendering the quest ribbon in that case). The easy-campaign scope is
 * passed in as `easy` (App already computes `isEasyCampaign(coopProfile)`),
 * so the hook stays free of profile/registry lookups.
 */
export function useCampaignProgress(easy: boolean, xp = 0, currentTier = 1, goalTier = 3): CampaignProgress {
  const coopId = getActiveCoopId();

  const [progress, setProgress] = useState<ProgressPayload>(() =>
    easy ? loadProgress(coopId) : { ...DEFAULT_PROGRESS },
  );
  // Live member count, refreshed on member events.
  const [memberCount, setMemberCount] = useState(0);
  const memberRef = useRef(memberCount);
  useEffect(() => {
    memberRef.current = memberCount;
  }, [memberCount]);

  const activeStep = easy ? (CAMPAIGN_STEPS[progress.stepIdx] ?? null) : null;

  const buildCtx = useCallback(
    (): ProgressCtx => ({
      coopId,
      memberCount: memberRef.current,
      baselineMembers: progress.baselineMembers,
      baselineJournal: 0,
      baselineSavings: 0,
      // Lazy DB helpers — Phase 2 only uses memberCount/baselineMembers;
      // Phase 3 wires real sales/journal/savings counters here.
      countSales: async () => 0,
      countJournalEntries: async () => 0,
      countSavingsDeposits: async () => 0,
      hasSeenAlert: (() => {
        try {
          return localStorage.getItem(SEEN_ALERT_KEY) === "1";
        } catch {
          return false;
        }
      })(),
      xp,
      currentTier,
      goalTier,
    }),
    [coopId, progress.baselineMembers, xp, currentTier, goalTier],
  );

  const recheck = useCallback(async () => {
    if (!easy || !activeStep) return;
    const ctx = buildCtx();
    const done = await evaluateStep(activeStep, ctx);
    setProgress((prev) => {
      // welcome is completed via markNarrationSeen, not the DB check.
      if (activeStep.id === "welcome") {
        const seen = prev.narrationSeenStep >= prev.stepIdx;
        if (seen && !prev.completedIds.includes("welcome")) {
          return { ...prev, completedIds: [...prev.completedIds, "welcome"] };
        }
        return prev;
      }
      if (done && !prev.completedIds.includes(activeStep.id)) {
        // DB-driven step completed: mark done AND auto-advance to the next
        // visible step (so the next Elder beat replays on return to Home).
        const completedIds = [...prev.completedIds, activeStep.id];
        let nextIdx = prev.stepIdx + 1;
        while (nextIdx < CAMPAIGN_STEPS.length && CAMPAIGN_STEPS[nextIdx].hidden) {
          nextIdx++;
        }
        const stepIdx = nextIdx >= CAMPAIGN_STEPS.length ? CAMPAIGN_STEPS.length : nextIdx;
        return { ...prev, completedIds, stepIdx };
      }
      return prev;
    });
  }, [easy, activeStep, buildCtx]);

  // Capture baseline + re-check on member changes. Done inside the event
  // callback (not a passive effect) to avoid cascading setState-in-effect.
  useEffect(() => {
    if (!easy) return;
    let alive = true;
    const refresh = async () => {
      const n = await getCoopMemberCount();
      if (!alive) return;
      memberRef.current = n;
      setMemberCount(n);
      setProgress((prev) => (prev.baselineMembers >= 0 ? prev : { ...prev, baselineMembers: n }));
      void recheck();
    };
    void refresh();
    const unsub = onMembersChanged(refresh);
    return () => {
      alive = false;
      unsub();
    };
  }, [easy, coopId, recheck]);

  // Re-check on tab focus (covers navigation-driven completions).
  useEffect(() => {
    if (!easy) return;
    const onFocus = () => void recheck();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [easy, recheck]);

  const markNarrationSeen = useCallback(() => {
    setProgress((prev) => {
      const idx = prev.stepIdx;
      const step = CAMPAIGN_STEPS[idx];
      if (!step) return prev;
      const completed = prev.completedIds.includes(step.id) ? prev.completedIds : [...prev.completedIds, step.id];
      // Acknowledging the active narration advances to the next (visible) step.
      let nextIdx = idx + 1;
      while (nextIdx < CAMPAIGN_STEPS.length && CAMPAIGN_STEPS[nextIdx].hidden) {
        nextIdx++;
      }
      const stepIdx = nextIdx >= CAMPAIGN_STEPS.length ? CAMPAIGN_STEPS.length : nextIdx;
      // `presentedNarrationStep` records that the step we are advancing INTO has
      // now been presented, so returning to Home won't replay its narration.
      return {
        ...prev,
        narrationSeenStep: idx,
        presentedNarrationStep: stepIdx,
        completedIds: completed,
        stepIdx,
      };
    });
  }, []);

  const advance = useCallback(() => {
    setProgress((prev) => {
      // Do not advance unless the active step is actually complete.
      const step = CAMPAIGN_STEPS[prev.stepIdx];
      const isComplete = step
        ? prev.completedIds.includes(step.id) || (step.id === "welcome" && prev.narrationSeenStep >= prev.stepIdx)
        : true;
      if (!step || !isComplete) return prev;
      // Skip hidden steps (Phase 3 will flip them on); find next visible.
      let nextIdx = prev.stepIdx + 1;
      while (nextIdx < CAMPAIGN_STEPS.length && CAMPAIGN_STEPS[nextIdx].hidden) {
        nextIdx++;
      }
      if (nextIdx >= CAMPAIGN_STEPS.length) {
        return { ...prev, stepIdx: CAMPAIGN_STEPS.length };
      }
      return { ...prev, stepIdx: nextIdx };
    });
  }, []);

  const completedCount = activeStep ? progress.completedIds.length : ACTIVE_CAMPAIGN_STEPS.length;
  const total = ACTIVE_CAMPAIGN_STEPS.length;
  const fraction = total === 0 ? 0 : Math.min(1, completedCount / total);

  const allDone = !activeStep;
  // `narrationSeen` (presentation) prevents replay on remount: once a step's
  // narration has been viewed it stays viewed. `acknowledged` (separate) is the
  // guard used by `advance` so a step can only be advanced once.
  const narrationSeen = !activeStep || progress.presentedNarrationStep >= progress.stepIdx;
  const acknowledged = !activeStep || progress.narrationSeenStep >= progress.stepIdx;

  return {
    activeStep: allDone ? null : activeStep,
    completedIds: progress.completedIds,
    steps: ACTIVE_CAMPAIGN_STEPS,
    progress: fraction,
    narrationSeen,
    acknowledged,
    markNarrationSeen,
    advance,
    recheck,
    isEasyCampaign: easy,
  };
}
