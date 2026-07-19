# Easy Mode Campaign — Design Review & Scorecard

Status: review of current (half-baked) state as of `dev` branch.
Scope: the "demo account / easy mode" exploration campaign — the pre-seeded
virtual cooperative that a user picks from the title screen, plus the in-app
RPG "campaign strip" that frames the whole experience as a guided quest.

---

## 1. What "the campaign" currently is

The easy-mode campaign is spread across four loosely-coupled layers:

| Layer | Files | Role |
|-------|-------|------|
| **Demo seed engine** | `src/db/seed-demo.ts`, `src/db/news.ts` | Clears + re-seeds the demo coop (`DEMO_COOP_UUID …0001`) at one of 3 tiers; seeds admin, COA, categories, inventory, members, board, news. |
| **Tier briefing content** | `src/features/System/ProfileSelect/demoTiers.ts` | 3 tiers (pemula / menengah / lanjutan): coop name, narrative, feature list, stats, real village codes, units. |
| **Selection & briefing UI** | `ProfileSelect.tsx`, `CampaignBriefingDialog.tsx`, `cooperativeDb.ts` | Title-screen demo card → tier picker → briefing popup → fresh/resume. Auto-login (skips PIN). |
| **In-app RPG frame** | `CampaignStrip.tsx`, `KopdesBuilding.tsx`, `memberEvents.ts` | Typewriter Village-Elder dialogue → persistent "living village" scene (building + crowd + leader) bound to tier/members/pengurus. |
| **Progression it rides on** | `docs/xp-wiring-plan.md`, `src/data/xp*.ts`, `src/data/readiness.ts` | XP sources + ERL 1–9 overlay; the "move 2 tiers" goal depends on these. |

The framing (per `docs/campaign-strip-plan.md`) is explicitly a **dogfooding /
LARP aid**: a Village Elder tasks the player with taking the coop "two tiers
ahead," and the strip visualizes that goal. It **deliberately ignores** the
"fake" features (Ranking, Sync, Impact, Development, Hibah).

---

## 2. Scorecard

Scored 1–5 (5 = ship-ready, complete, coherent). Weighted overall at the end.

| # | Dimension | Score | Notes |
|---|-----------|:-----:|-------|
| 1 | **Onboarding / zero-friction entry** | 4/5 | Demo card + auto-login (skip PIN) + fresh/resume is genuinely smooth. Strong first impression. |
| 2 | **Narrative / story** | 2/5 | A 4-line Elder intro and 3 tier blurbs exist, but there is **no story arc** — no beginning→middle→end, no stakes, no payoff beyond a "🎉 selesai" chip. Story is decoration, not a spine. |
| 3 | **Guided task flow (the actual "campaign")** | 1/5 | **This is the half-baked core.** No quest/step engine, no objectives list, no "do X next" guidance. `campaign-strip-plan.md:109` lists step-engine/narration-table as *out of scope*. A user can (and will) ignore the campaign entirely. The Elder says "register residents, record finances" but nothing tracks or rewards those steps. |
| 4 | **Feature coverage / showcase** | 3/5 | Seed data touches members, inventory, COA, board, news, savings ledger. But nothing *walks* the user to POS, accounting, simpan-pinjam, layout planner, feasibility, EWS, etc. Coverage exists in data, not in journey. |
| 5 | **Realistic initial account state** | 3/5 | Members have deterministic NIK/demographics/savings (good). BUT: **COA is hardcoded identical for all 3 tiers** (`seed-demo.ts:100` always seeds the same chart; the function body sits at line 148) — a "pemula" 4-month coop shows the same ~Rp2.5B balance sheet as a 5-year "lanjutan" coop. No journal entries, no sales history, no loans, no EWS alerts derived from data. Financials are a static prop, not a lived-in ledger. |
| 6 | **Tier differentiation** | 3/5 | xp/health/rag, member count, inventory, categories differ. But COA, news, savings formula, board (always 3) do not scale. `lanjutan` advertises 16 modules but the campaign itself only exercises ~7. |
| 7 | **Progression reachability** | 2/5 | Goal = +2 tiers via XP. Only `member_joined` (+5) is wired today; `trade_completed`/`weekly_active` are still a *plan* (`xp-wiring-plan.md`). From pemula (12 XP) reaching +2 tiers by clicking is plausible; from lanjutan (82 XP) it is near-impossible and the "win" never fires. Goal math is not validated per tier. |
| 8 | **Visual polish** | 4/5 | `CampaignStrip` is well-crafted: typewriter, tier pips, shimmer, living scene, emoji crowd, leader crown, win banner. Uses a `/campaign-bg.jpg` backdrop. Reads as a real game UI. |
| 9 | **i18n / localization** | 4/5 | `campaign.*` + `profileSelect.*` translated EN/ID with a script array. Solid. Minor: DEFAULT_SCRIPT fallback is ID-only. |
| 10 | **Documentation coherence** | 2/5 | `campaign-strip-plan.md` header still says **"planned — not implemented"** though it's shipped & wired. Full-width (plan) vs. 3-column (`SPEC-topbar-refinement.md`) conflict unresolved. `lanjutan.features[]` claims Ranking/Sync which the plan calls "deliberately fake." README references a missing `docs/images/demo-exploration.png`. |
| 11 | **Technical soundness** | 4/5 | Clean: no new DB/store/router, event signals (no polling), idempotent news, per-coop `seen` flag, deterministic seeding. Well-guarded. |

### Weighted overall

Story + guided flow are the *point* of a campaign, so they weigh double.

```
Onboarding        4  ×1  =  4
Narrative         2  ×2  =  4
Guided flow       1  ×2  =  2
Feature coverage  3  ×1  =  3
Initial state     3  ×1.5=  4.5
Tier diff         3  ×1  =  3
Progression       2  ×1.5=  3
Visual polish     4  ×1  =  4
i18n              4  ×1  =  4
Doc coherence     2  ×1  =  2
Tech soundness    4  ×1  =  4
                  ─────────────
weighted sum = 37.5 / max 70  →  ≈ 2.7 / 5
```

> Arithmetic note: the weight column sums to 14 (1+2+2+1+1.5+1+1.5+1+1+1+1), so the
> maximum weighted score is 14 × 5 = **70**, not 66. 37.5 / 70 ≈ 0.536 → **≈ 2.7 / 5**
> (the prior draft's "66 / 2.8" over-stated the score by ~0.1).

**Overall: 2.7 / 5 — "a beautiful shell around a missing game."**

### Dimensions deliberately not given a separate row

The 11 rows above stay as the scorecard. For completeness, these angles were
considered but folded into existing rows rather than scored on their own (so the
weighted math above stays intact):

- **Teaching-alignment to PAKDE's real goal.** PAKDE exists to *teach* Indonesian
  coop administration. The campaign never points the user at the actual modules it
  seeds (POS, accounting, simpan-pinjam, EWS), so it fails the app's core pedagogical
  aim — captured here by the low "Guided flow" (1) and "Feature coverage" (3) scores.
- **Accessibility.** No `prefers-reduced-motion` guard for the typewriter/shimmer/bounce
  loops; emoji crowd has no text alternative. Acceptable for a demo, but a launch blocker
  if the strip ships outside "easy mode." Reflected in "Visual polish" (4) being generous.
- **Replayability / long-term pull.** After the intro replays once and the win chip
  shows, there is no reason to return to the strip. The "Dialog" button is the only
  re-engagement hook.
- **Error / edge handling.** Seeding reset, `localStorage` unavailability, and
  idempotent news are already credited under "Technical soundness" (4).

---

## 3. What's strong (keep)

- **Frictionless entry** — auto-login demo, fresh-vs-resume, PIN skip.
- **The CampaignStrip visual language** — Elder, living village, crowd bound to
  real member count, win state. This is the emotional hook; do not rebuild it.
- **Deterministic, law-aware seeding** — valid NIKs, pengurus-must-be-anggota,
  savings mirrored into the ledger.
- **Clean tech posture** — event signals, no schema churn, idempotent news.
- **ERL 1–9 overlay concept** — gives progression external legitimacy.

---

## 4. Gaps that make it "half-baked"

1. **No campaign spine.** There is no ordered list of objectives, no "you did
   it" per step, no gating, no narration tied to real actions. The Elder gives a
   quest, then the app forgets the quest exists. *This is the #1 gap.*
2. **Story is a costume, not a plot.** No arc, no recurring beats, no reason to
   care about tier N+2 beyond a chip.
3. **Static, tier-blind financials.** Identical COA at every tier; no journal
   history, no sales, no loans, no derived EWS alerts. The account doesn't feel
   *lived in*, and accounting/EWS features have nothing real to show.
4. **Progression not validated.** XP sources half-wired; +2-tier goal
   unreachable (or trivially reached) depending on tier. No per-tier math check.
5. **Advertised ≠ deliverable.** `lanjutan` lists 16 modules incl. deliberately
   fake ones; the campaign only meaningfully drives ~7.
6. **Doc drift.** Stale status header, layout conflict, missing image, feature
   list mismatch.

---

## 5. Recommendations (feed into the full plan)

- **P0 — Build a lightweight campaign step engine.** An ordered `quest[]` of
  real, checkable objectives ("Register your first resident", "Ring up a sale",
  "Record a savings deposit", "Read the health alert"), each tied to an existing
  event/DB check, each awarding XP and advancing the Elder's narration. Reuse
  `memberEvents`/`pengurusEvents` pattern; persist progress in `localStorage`
  per coop (mirrors the `seen` flag).
- **P0 — Turn the 4-line intro into a 3-act story** (Arrival → Building the coop
  → Recognition) whose beats fire as steps complete, ending in the win state.
- **P1 — Make the starting account lived-in and tier-scaled.** Seed journal
  entries, a few past sales, some loans, and let COA/health/EWS derive from
  them. `pemula` = thin ledger + a red EWS alert to fix; `lanjutan` = rich
  history.
- **P1 — Lock the "easy" campaign to `pemula`** as the canonical guided story
  (menengah/lanjutan remain free-explore sandboxes) so the guided path has one
  well-tuned XP curve that actually reaches +2 tiers.
- **P1 — Wire the XP sources** the plan already specifies, and validate the
  pemula goal math end-to-end.
- **P2 — Reconcile docs**: update the stale header, resolve full-width vs.
  3-column, trim `features[]` to what the campaign truly exercises, add/replace
  the missing README image.

---

## 6. One-line verdict

The demo is a **polished, frictionless shell with no game inside it**: gorgeous
entry and a lovely village vignette, but the promised "campaign" (guided,
story-driven feature exploration) does not yet exist. The next step is to give
it a spine — a small step engine + a 3-act story + a lived-in starting account.

---

## 7. Reviewer verification notes

Independently re-checked the factual claims against source on `dev` (2026-07-19):

**Verified correct (no change):**
- COA is seeded identically for every tier — `seedDemoCooperativeAtLevel` calls
  `seedDemoCoaAccounts` unconditionally (`src/db/seed-demo.ts:100`); the hardcoded
  account list lives at `seed-demo.ts:148`. Claim stands.
- Members are deterministic (index-keyed NIK/age/gender/RT-RW); board is always 3
  (ketua/sekretaris/bendahara = `mem-demo-0/1/2`); savings (`pokok`+`wajib`) are
  mirrored into `simpanan_anggota`. All confirmed in `seed-demo.ts:380–461`.
- `demoTiers.ts` exposes 3 tiers; `lanjutan.features` lists 16 entries including
  "Ranking" and "Sinkronisasi" (Sync). Confirmed.
- `CampaignStrip.tsx` does typewriter→scene, has **no** step engine, uses a per-coop
  namespaced `seen` flag (`seenKeyFor(coopId)`, line 26), and loads `/campaign-bg.jpg`
  (line 158). Confirmed.
- `campaign-strip-plan.md` header still reads "planned — not implemented" (line 3);
  step engine / narration table listed out of scope (line 109); fake features
  (Ranking, Sync, Impact, Development, Hibah) deliberately ignored (lines 28, 110).
  Confirmed.
- `xp-wiring-plan.md` frames `trade_completed` (+3) and `weekly_active` (+1) as a
  wiring plan. Grep of `src/hooks/useSales.ts` and `Dashboard.tsx` finds **no**
  `awardXp` call for either — only `member_joined` (+5) is actually wired
  (`useMembers.ts:274`). Claim stands.
- `src/i18n/locales/id.json` `campaign.script` is a 4-line, Indonesian-translated array
  (lines 62–67). Confirmed.

**Corrections made:**
1. **Weighted-sum denominator.** Weight column sums to 14 → max weighted score is
   **70**, not 66. Normalized score is 37.5 / 70 ≈ **2.7 / 5** (was mis-stated as
   2.8 / 5). Weighted sum (37.5) was already correct.
2. **Balance-sheet figure.** The hardcoded COA sums to ≈ Rp2.5B (assets Rp1.29B +
   liabilities Rp0.45B + equity Rp0.815B), not "Rp1.9B". Reworded for accuracy; the
   underlying point (identical COA across tiers) is unchanged.
3. Added a short "Dimensions not separately scored" note (accessibility,
   teaching-alignment, replayability, edge handling) so the critique is complete
   without disturbing the 11-row scorecard or its math.

**Confirmed final score: 2.7 / 5** ("a beautiful shell around a missing game").
