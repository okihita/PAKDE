# PRD — Easy-Mode Campaign Implementation

Status: proposal (not committed). Implements `docs/easy-campaign-plan.md`.
Companion: `docs/easy-campaign-review.md` (current-state score 2.7/5),
`docs/campaign-strip-plan.md`, `docs/xp-wiring-plan.md`.

This PRD splits the easy-campaign work into **4 sequential phases**. Each phase:
- **compiles** (`pnpm check` green) and **passes tests** (`pnpm test` green),
- is **manually testable** end-to-end on its own,
- **builds strictly on top of the previous phase's foundation**.

Phase 1 is a **clean-up / lockdown** foundation: everything except member
registration and committee (pengurus) assignment is disabled for the easy
campaign. Phases 2–4 progressively re-introduce features through the guided
story from the easy-campaign plan.

Scope note: all campaign behavior is scoped to the **demo `pemula` coop only**
(`is_demo === 1` + `pemula` level). Real coops and the `menengah`/`lanjutan`
sandboxes are never gated by campaign logic. No DB schema, Rust, or router
changes in any phase — state lives in `localStorage` + existing event signals.

---

## Global constraints (all phases)

- No new SQLite schema, no new Rust command, no new router — per the plan.
- All user-facing strings in `campaign.*` (EN + ID), per AGENTS.md.
- Reuse existing primitives: `CampaignStrip`, `KopdesBuilding`, `moduleUnlock`,
  `guardedSetActiveTab`, `memberEvents`/`pengurusEvents` signal pattern,
  `localStorage` keys namespaced by coop id (mirrors `pakde-campaign-seen:<id>`).
- Every phase ends with a green `pnpm check` + `pnpm test` and a manual test
  script that a non-author can run.

Key existing anchors (verified in code):
- `src/features/System/moduleUnlock.ts` — `TABS_LEVEL_REQUIREMENTS`,
  `isTabUnlocked(tab, score)`, `getUnlockRequirementLabel(tab)`.
- `src/App.tsx:426` — `guardedSetActiveTab` already redirects locked tabs to
  `home` using `isTabUnlocked`.
- `src/features/System/Sidebar.tsx` — renders locked tabs with a lock icon via
  `isTabUnlocked(item.id, xp)`.
- `src/db/seed-demo.ts` — seeds the demo coop; already clears
  `pakde-campaign-seen` on reseed (the place to also reset campaign progress).
- Members + committee (pengurus) assignment both live under tab id **`anggota`**
  (`src/features/Community/Members/*`).

---

## Phase 1 — Clean-up & Lockdown (the foundation)

**Objective.** Establish a single, campaign-aware gate that, for the easy
campaign, disables every module **except Home, Member registration (`anggota`),
and committee assignment** (which lives inside `anggota`). This replaces the
"beautiful shell with no rails" with a focused, safe starting surface the later
phases open up.

### Deliverables
1. **`src/features/System/campaignGate.ts` (NEW)** — the campaign lockdown source
   of truth, layered on top of `moduleUnlock` (does not replace it):
   ```ts
   /** Tabs allowed while the easy campaign is active, before any step unlocks. */
   export const EASY_CAMPAIGN_BASE_TABS: TabId[] = ["home", "anggota", "settings"];
   /** True when the active coop is the guided easy campaign (demo + pemula). */
   export function isEasyCampaign(profile): boolean;
   /** Effective gate: campaign lockdown ∩ existing moduleUnlock. */
   export function isTabAllowed(tab, profile, xp): boolean;
   ```
   `isTabAllowed` returns `isTabUnlocked(tab, xp)` for non-campaign coops
   (unchanged behavior), and `EASY_CAMPAIGN_BASE_TABS.includes(tab)` for the easy
   campaign in Phase 1 (later phases widen the allowed set).
2. **`App.tsx`** — route `guardedSetActiveTab` through `isTabAllowed(tab,
   coopProfile, xp)` instead of raw `isTabUnlocked`. Locked-tab attempts still
   redirect to `home`. On campaign entry, force `activeTab = "home"`.
3. **`Sidebar.tsx`** — replace `isTabUnlocked(item.id, xp)` with
   `isTabAllowed(item.id, coopProfile, xp)` so disabled modules render with the
   existing lock icon + tooltip. Add a campaign-specific tooltip label
   (`campaign.locked.hint`) explaining the module unlocks later in the story.
4. **Committee assignment stays reachable** — confirm pengurus assignment UI
   inside `anggota` is not additionally gated; if it is, allow it under the
   campaign base set.
5. **i18n** — `campaign.locked.title`, `campaign.locked.hint` (EN + ID).
6. **Tests** — `campaignGate.test.ts`: non-campaign coop behaves exactly like
   `isTabUnlocked` (regression lock); easy campaign allows only base tabs;
   `isEasyCampaign` true only for demo+pemula.

### Explicitly NOT in Phase 1
- No step engine, no new seed data, no XP wiring, no story beats. The
  `CampaignStrip` keeps its current intro→scene behavior untouched.

### Compiles & manually testable
- `pnpm check` + `pnpm test` green.
- Manual:
  1. Start a fresh **pemula** demo → lands on Home.
  2. Sidebar shows **only** Home + Anggota active; every other module shows the
     lock icon with the campaign hint tooltip.
  3. Open Anggota → register a new member → success. Assign a committee position
     (pengurus) → success.
  4. Try to reach a locked tab (command palette / quick-stat) → redirected to
     Home, no crash.
  5. Start a **menengah** or **lanjutan** demo, and a **real** coop → all modules
     behave exactly as today (no lockdown). Confirms the gate is campaign-scoped.

---

## Phase 2 — Campaign Spine: Step Engine + Act I (built on Phase 1)

**Objective.** Introduce the guided quest engine and the first story beats on top
of the Phase-1 lockdown. Steps 1–2 of the plan (`welcome`, `register_member`)
become real, checkable, story-driven objectives. Completing `register_member`
**unlocks the committee/next base action** and demonstrates the unlock loop.

### Deliverables
1. **`src/features/Home/Dashboard/campaignQuests.ts` (NEW)** — `CampaignStep[]`,
   `CampaignCtx`, and pure completion checks, exactly as specified in the plan
   §3.1–3.2. Phase 2 wires steps `welcome` and `register_member` only (later
   steps present but inert/hidden).
2. **`src/features/Home/Dashboard/useCampaignProgress.ts` (NEW)** — hook that
   loads/persists progress to `localStorage["pakde-campaign-progress:<coopId>"]`,
   captures baseline counts at first run, re-checks the active step on
   `onMembersChanged` + tab focus, and exposes `{ activeStep, completed[],
   advance() }`.
3. **`CampaignStrip.tsx`** — add the **quest ribbon** (active step title +
   one-line hint + "➜ Buka" deep-link button) under the tier track, and a
   collapsed **checklist** of completed steps. Convert the single `seen` boolean
   into a per-step narration index so each step change replays the Elder beat
   then returns to scene (plan §4.1–4.2). Add an `onNavigate?: (tab) => void`
   prop.
4. **Deep-link wiring** — thread `onNavigate` from `App.tsx` →
   `Dashboard` → `CampaignStrip`, calling `guardedSetActiveTab`. (Dashboard cards
   do **not** currently navigate; `setActiveTab` lives only in `App.tsx`, so the
   prop must be threaded explicitly.)
5. **`campaignGate.ts`** — widen the allowed set as steps complete: completing
   `register_member` keeps `anggota` open and prepares Phase-3 unlocks. The gate
   reads campaign progress so unlocked tabs persist.
6. **Seed baseline** — in `seed-demo.ts`, capture and store the pemula baseline
   member count so "register a NEW member" is robust to pre-seeded data; clear
   `pakde-campaign-progress:<id>` on reseed (next to the existing `seen` reset).
7. **i18n** — `campaign.steps.welcome.*`, `campaign.steps.register_member.*`,
   and extended `campaign.script` Act-I beats (EN + ID).
8. **Tests** — `campaignQuests.test.ts`: `register_member.isDone` flips only when
   member count exceeds the captured baseline; step ordering; progress
   serialization round-trip.

### Compiles & manually testable
- `pnpm check` + `pnpm test` green.
- Manual:
  1. Fresh pemula demo → Home shows the Elder Act-I narration, then the quest
     ribbon with step `welcome` → advancing marks it done, reveals
     `register_member`.
  2. Click "➜ Buka" on `register_member` → navigates to Anggota.
  3. Register a new member → return to Home → step auto-completes (checklist ✓),
     XP bar/crowd update, next Elder beat plays.
  4. Reseed the demo → progress resets, story replays from `welcome`.
  5. Sandbox/real coops: no quest ribbon, no forced steps (regression).

---

## Phase 3 — Act II Operations + XP Economy (built on Phase 2)

**Objective.** Deliver the heart of the campaign: steps 3–6 (`first_sale`,
`record_books`, `collect_savings`, `read_alert`), each unlocking its module as
the story reaches it, each backed by a **real** completion check and **wired
XP**. This is where Sales, Accounting, Simpan Pinjam, and EWS come online.

### Deliverables
1. **XP sources wired** (per `docs/xp-wiring-plan.md`): add `trade_completed`
   (+3) and `weekly_active` (+1) to `xp-core.ts`/`xp.ts`, plus a new
   `step_complete` source for step-bonus XP. Fire `trade_completed` after
   `processCheckout` commits in `src/hooks/useSales.ts` (guarded; `txId` in
   scope at line 144). Update `xp.test.ts` for the new source keys.
2. **New event signals** — `src/lib/salesEvents.ts`, `src/lib/journalEvents.ts`,
   `src/lib/savingsEvents.ts` (20-line mirrors of `memberEvents.ts`), emitted
   from the respective mutation hooks so the step engine re-checks without
   polling.
3. **`campaignQuests.ts`** — wire `first_sale` (`countSales() >= 1` beyond
   baseline), `record_books` (`countJournalEntries()` beyond baseline),
   `collect_savings` (`countSavingsDeposits()` beyond baseline), `read_alert`
   (`hasSeenAlert` localStorage flag set when the EWS/health view is opened).
   Confirm the underlying tables exist (sales/transactions, journal entries,
   `simpanan_anggota`).
4. **Progressive unlock** — `campaignGate.ts` opens `sales` on reaching
   step 3, `accounting` on step 4, `anggota`'s savings on step 5, and the
   health/EWS surface on step 6, each gated behind completing the prior step.
   Existing `moduleUnlock` XP thresholds still apply as a floor.
5. **Weekly bonus** — add the Beranda "Claim Weekly Bonus" button + gate
   (`canClaimWeeklyXp`), per xp-wiring-plan, so XP is visibly multi-source.
6. **i18n** — `campaign.steps.first_sale.*` … `read_alert.*` + Act-II script
   beats (EN + ID).
7. **Tests** — extend `campaignQuests.test.ts` for steps 3–6 checks; keep
   `xp.test.ts` green with the new sources.

### Compiles & manually testable
- `pnpm check` + `pnpm test` green.
- Manual (continuing a Phase-2 playthrough):
  1. After `register_member`, `first_sale` becomes active; Sales unlocks; ring up
     a sale → step completes, `trade_completed` +3 fires, XP bar moves.
  2. `record_books` unlocks Accounting; post a journal entry → step completes.
  3. `collect_savings` → record a deposit in Simpan Pinjam → step completes.
  4. `read_alert` → open the health/EWS view → step completes.
  5. Claim the weekly bonus on Beranda → +1 XP, button greys until next ISO week.
  6. Verify each module was **locked before** its step and **open after**.

---

## Phase 4 — Act III Win State, Lived-in Seed & Polish (built on Phase 3)

**Objective.** Close the loop: make the +2-tier goal actually reachable, fire the
Act III recognition beat + win state, and make the starting account feel real and
tier-scaled. Final housekeeping from the review.

### Deliverables
1. **Goal reachable & validated** — add `step_complete` bonus XP so a full
   pemula playthrough of the 6 actionable steps crosses **tier 4** (curve
   confirmed: tier 4 `minXp = 30`; pemula seeds at xp 12 → needs ≥18 XP). Tune
   step-bonus XP by an actual playthrough; ensure the win state fires and does
   not overshoot trivially.
2. **`reach_goal` step + Act III** — final step completes at
   `getCurrentLevel(xp).tier >= goalTier`; plays the closing Elder beat; the
   existing `KopdesBuilding` wing + "🎉 kampanye selesai" banner now genuinely
   triggers. After completion, `campaignGate` opens the remaining "real" modules
   (Statistik, Leveling) for free exploration; deliberately-fake modules stay
   hidden per the plan.
3. **Lived-in, tier-scaled seed** (`seed-demo.ts`, plan §5):
   - Replace the single hardcoded COA with `COA_BY_TIER` — pemula gets a thin,
     believable 4-month balance sheet (assets just above the Rp50Jt tier-1
     threshold), not the current ~Rp2.5B sheet.
   - Seed 3–5 consistent past journal entries and 2–3 past POS sales for pemula
     (so Accounting/Statistik aren't empty; the player's own actions go beyond
     baseline). menengah/lanjutan scale up.
   - Derive pemula health (18/Merah) from the seeded data and seed exactly ONE
     concrete EWS finding for `read_alert` to surface; acknowledging it nudges
     health up (the "you fixed it" beat).
   - Add one pemula "Dinas warning" news item to seed the stakes.
4. **Housekeeping (from the review)** — trim `demoTiers.ts`
   `lanjutan.features[]` to modules the app truly exposes; update
   `campaign-strip-plan.md` status header from "planned — not implemented" to
   "shipped"; resolve full-width vs. 3-column with `SPEC-topbar-refinement.md`;
   add/replace the missing `docs/images/demo-exploration.png`; fix
   `DEFAULT_SCRIPT` fallback to be locale-aware.
5. **i18n** — `campaign.steps.reach_goal.*` + Act-III script beats (EN + ID).
6. **Tests** — seed sanity test: pemula COA totals are tier-appropriate and the
   ledger is internally consistent; `reach_goal.isDone` true at goal tier.

### Compiles & manually testable
- `pnpm check` + `pnpm test` green.
- Manual (full run):
  1. Fresh pemula demo → thin balance sheet, non-empty ledger (3–5 entries),
     2–3 past sales, exactly one red EWS finding, Dinas news item.
  2. Complete all 6 actionable steps → XP crosses tier 4 → `reach_goal`
     completes → Act III beat plays → building gains wing + 🎉 banner.
  3. Post-win, Statistik/Leveling become freely explorable; fake modules remain
     hidden.
  4. menengah/lanjutan seed richer, internally-consistent history; COA differs
     per tier; no forced steps (regression).
  5. Reseed resets `seen` + `progress`; full story replays cleanly.

---

## Cross-phase acceptance summary

| Phase | Compiles | Manually testable milestone | Foundation it lays |
|-------|:--------:|-----------------------------|--------------------|
| 1 | ✅ | Only Home + Anggota (+committee) usable in easy campaign; others locked | Campaign-aware gate (`campaignGate`) + scoping |
| 2 | ✅ | Guided steps `welcome`→`register_member` with Elder beats & deep-links | Step engine + progress persistence + quest ribbon |
| 3 | ✅ | Sales/Accounting/Savings/EWS unlock via real steps; XP multi-source | Wired XP economy + progressive unlock + signals |
| 4 | ✅ | +2-tier goal reached, win state fires, lived-in tier-scaled seed | Complete, tuned, polished easy campaign |

Target outcome: from the reviewed **2.7 / 5** to a coherent, guided, lived-in
easy campaign that teaches the app's core features — delivered in four
independently shippable, testable increments.

---

## Risks & mitigations

- **XP overshoot/undershoot** — step-bonus XP is tunable data; validate with a
  real Phase-4 playthrough before locking values.
- **Gate regressions on real coops** — Phase-1 test pins non-campaign behavior
  to the current `isTabUnlocked` output; run it every phase.
- **Multi-beat narration rework** — the `seen` boolean → per-step index change is
  the riskiest UI edit; isolate it in Phase 2 behind the existing typewriter/
  scene machine, no visual redesign.
- **Baseline-count drift** — capture baselines at seed time (not first render) so
  "add a NEW one" checks can't be satisfied by pre-seeded rows.
