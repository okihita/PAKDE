// ── Easy-mode campaign gate ─────────────────────────────────────
//
// Phase 1 of the easy-campaign PRD (docs/easy-campaign-prd.md): a
// campaign-aware lockdown layered ON TOP OF the existing `moduleUnlock`
// gating. For the guided "easy" campaign (the demo cooperative seeded at the
// `pemula` tier) every module is disabled EXCEPT Home, Member registration
// (`anggota`, which also hosts committee/pengurus assignment) and Settings.
//
// For every other profile — real coops and the `menengah`/`lanjutan` demo
// sandboxes — this gate is a pass-through to `isTabUnlocked`, so their
// behavior is unchanged.
//
// No new DB/schema/Rust. The active demo tier is read from the same
// localStorage key ProfileSelect writes (`pakde-demo-tier`).

import { isTabUnlocked, type TabId } from "@/features/System/moduleUnlock";
import type { DemoLevel } from "@/db/seed-demo";

/** Minimal shape needed to decide the gate — a subset of `CooperativeProfile`. */
export interface CampaignProfileLike {
  is_demo?: number;
}

/** Local mirror of `isDemoCooperative` — inlined to keep this module free of
 *  the Tauri-heavy `@/db/seed-demo` runtime import (type-only import above). */
const isDemoProfile = (p?: CampaignProfileLike | null): boolean => !!p && p.is_demo === 1;

/**
 * Tabs allowed while the easy campaign is active, before any story step widens
 * the set. `anggota` covers both member registration and committee (pengurus)
 * assignment. `home` and `settings` are always-on utility surfaces.
 *
 * Later PRD phases extend the allowed set as steps complete; Phase 1 is the
 * fixed base lockdown.
 */
export const EASY_CAMPAIGN_BASE_TABS: readonly TabId[] = ["home", "anggota", "settings"] as const;

/** localStorage key ProfileSelect uses to remember the chosen demo tier. */
const DEMO_TIER_KEY = "pakde-demo-tier";

/** Read the persisted demo tier (defaults to null when unavailable/unset). */
export function getActiveDemoTier(): DemoLevel | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(DEMO_TIER_KEY);
    return raw === "pemula" || raw === "menengah" || raw === "lanjutan" ? raw : null;
  } catch {
    return null;
  }
}

/**
 * True when the active profile is the guided easy campaign: the demo
 * cooperative seeded at the `pemula` tier.
 *
 * `tier` is injectable for testability; when omitted it is read from
 * localStorage (`pakde-demo-tier`).
 */
export function isEasyCampaign(
  profile?: CampaignProfileLike | null,
  tier: DemoLevel | null = getActiveDemoTier(),
): boolean {
  return isDemoProfile(profile) && tier === "pemula";
}

/**
 * Effective gate for a tab: the campaign lockdown intersected with the existing
 * `moduleUnlock` thresholds.
 *
 * - Easy campaign: allowed only when the tab is in the campaign base set AND
 *   `isTabUnlocked` (the moduleUnlock floor still applies).
 * - Everything else: identical to `isTabUnlocked` (pure pass-through).
 */
export function isTabAllowed(
  tab: TabId,
  profile?: CampaignProfileLike | null,
  xp = 0,
  tier: DemoLevel | null = getActiveDemoTier(),
): boolean {
  if (!isEasyCampaign(profile, tier)) {
    return isTabUnlocked(tab, xp);
  }
  return EASY_CAMPAIGN_BASE_TABS.includes(tab) && isTabUnlocked(tab, xp);
}
