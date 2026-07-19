# Easy Mode Campaign — Complete Design Plan

Status: proposal (design-complete, ready to implement).
Supersedes the ad-hoc pieces reviewed in `docs/easy-campaign-review.md`
(current state scored **2.7 / 5** — "a beautiful shell with no game inside").
Companion docs: `docs/campaign-strip-plan.md` (visual strip, shipped),
`docs/xp-wiring-plan.md` (XP sources + ERL overlay).

Goal of this plan: turn the polished-but-empty demo into a **complete,
story-driven "easy mode" campaign** that guides a first-time user through the
app's core features, on top of a **realistic, lived-in starting account**.

---

## 1. Design principles

1. **One canonical guided story, on `pemula`.** The "easy" campaign is the
   `pemula` tier — a brand-new coop the player grows. `menengah`/`lanjutan`
   stay as free-explore sandboxes (no forced steps). This gives the guided path
   exactly one XP curve to tune and one narrative to write well.
2. **Story = the tutorial.** Every teaching beat is a story beat. The player is
   never told "click here"; the Village Elder gives an in-world reason, and
   completing the real action advances the plot.
3. **Real actions only.** Each step is satisfied by a genuine DB/event check
   (a member really exists, a sale really posted), never a fake "OK, done"
   button. This dogfoods the app and keeps XP honest.
4. **Reuse, don't rebuild.** Keep `CampaignStrip`, `KopdesBuilding`, the seed
   engine, the event-signal pattern, and the ERL overlay. Add a thin step
   engine and richer seed data around them.
5. **Zero new backend / schema.** State in `localStorage` per coop (mirrors the
   existing `pakde-campaign-seen:<coopId>` flag). No new Rust, no migrations.

---

## 2. The story: "Membangun Koperasi Desa" (3 acts)

A short arc with a beginning, middle, and payoff. The Elder (Penatua Desa) is
the mentor/quest-giver; the player is the newly-appointed **Pengurus** of a
4-month-old coop that is struggling (red EWS alert) and must be brought to life.

**Act I — Kedatangan (Arrival).** The Elder greets the new Pengurus. The coop
has 20 members on paper but no life: an empty till, an unhealthy ledger, a
warning from the Dinas Koperasi. *Emotional hook: "This village is counting on
you."* Teaches: orientation (Beranda, health, the goal = grow 2 tiers).

**Act II — Menghidupkan Koperasi (Bringing it to life).** The bulk of the
campaign. The Elder asks the player, beat by beat, to actually operate the coop:
welcome a new member, open the shop and ring up the first sale, record the books,
collect a savings deposit, and read + respond to the health alert. Each real
action visibly grows the village (crowd, building, XP bar) and moves toward the
+2-tier goal. Teaches: Anggota, Penjualan/POS, Akuntansi, Simpan Pinjam, EWS.

**Act III — Pengakuan (Recognition).** The coop crosses the goal tier. The
building gains its wing, the "🎉 kampanye selesai" banner fires, and the Elder
delivers a closing beat: the village is now self-sufficient; explore freely.
Teaches: where to go next (Statistik, Leveling/ERL, the sandbox tiers).

Narrative beats are delivered through the **existing** dialogue box in
`CampaignStrip` (typewriter → scene), now re-entered per beat instead of once.

---

## 3. The step engine (the missing spine)

A tiny, data-driven ordered quest list. **No new store, no DB, no router.**

### 3.1 Data model (`src/features/Home/Dashboard/campaignQuests.ts`, NEW)

```ts
export interface CampaignStep {
  id: string;                 // stable key, used in localStorage
  act: 1 | 2 | 3;
  titleKey: string;           // i18n: campaign.steps.<id>.title
  hintKey: string;            // i18n: one-line "why", in-world
  /** i18n key of the Elder line(s) shown when this step becomes active. */
  narrationKey: string;
  /** Real completion check against the active coop DB. Pure read. */
  isDone: (ctx: CampaignCtx) => Promise<boolean> | boolean;
  /** Tab to deep-link to when the user clicks the step. */
  target: TabId;             // e.g. "members", "sales", "accounting"
  xpHint: number;            // expected XP from doing this (for the bar)
}

export interface CampaignCtx {
  coopId: string;
  memberCount: number;       // from getCoopMemberCount()
  // lazy DB helpers injected so checks stay pure/testable
  countSales: () => Promise<number>;
  countJournalEntries: () => Promise<number>;
  countSavingsDeposits: () => Promise<number>;
  hasSeenAlert: boolean;     // localStorage flag
}
```

### 3.2 The canonical steps (pemula easy campaign)

| # | Act | id | Real completion check | Target | Teaches |
|---|-----|----|----|----|----|
| 1 | I | `welcome` | dialogue Act-I beats seen | home | orientation |
| 2 | II | `register_member` | `memberCount > seedCount` (a NEW member added) | members | Anggota / NIK |
| 3 | II | `first_sale` | `countSales() >= 1` | sales | POS / inventory |
| 4 | II | `record_books` | `countJournalEntries() > seedCount` | accounting | SAK-EP books |
| 5 | II | `collect_savings` | `countSavingsDeposits() > seedCount` | savings | Simpan Pinjam |
| 6 | II | `read_alert` | `hasSeenAlert` (opened EWS/health) | home/health | EWS |
| 7 | III | `reach_goal` | `getCurrentLevel(xp).tier >= goalTier` | home | win / ERL |

Steps unlock in order. Step N's narration appears when N becomes active; the
player performs the real action anywhere in the app; on next Beranda focus (or
via the existing event signals) the engine re-checks `isDone`, marks it complete,
advances, and plays the next Elder beat.

### 3.3 Progress persistence

- `localStorage["pakde-campaign-progress:<coopId>"]` = `{ stepIdx, seenActs }`.
- Reset on reseed (same place `pakde-campaign-seen` is cleared in
  `seed-demo.ts`).
- Baseline counts (`seedCount` of members/journal/savings) captured at seed time
  into the same key, so "add a NEW one" checks are robust to the pre-seeded data.

### 3.4 Re-check triggers (no polling)

Reuse existing signals + add checks on tab focus:
- `onMembersChanged` → re-check step 2.
- New `onSalesChanged` / `onJournalChanged` signals (20-line mirrors of
  `memberEvents.ts`) emitted from `useSales`/accounting mutations → steps 3–5.
- `xp` prop change (already flows to `CampaignStrip`) → step 7.
- Opening the health/EWS view sets `hasSeenAlert` → step 6.

---

## 4. UI changes (small, additive)

1. **`CampaignStrip` — add a quest ribbon** under the tier track: the current
   step title + one-line hint + a "➜ Buka" button that deep-links to `target`.
   Completed steps collapse to a checklist row (✓). Keeps the h-28 dialogue/scene
   box unchanged.
2. **Dialogue box becomes multi-beat.** Instead of one `seen` boolean, the box
    replays the *active step's* narration when the step changes, then returns to
    scene. The existing typewriter/scene machine is reused verbatim.
    **Feasibility note (verified):** `CampaignStrip` currently persists a single
    `pakde-campaign-seen:<coopId>` flag and flips to `scene` mode permanently
    after the first run; per-beat replay therefore requires reworking that seen
    logic (e.g. store a `lastNarratedStep` index keyed to progress, not a single
    boolean) while still keeping the "first-visit intro" gating. Doable, but call
    it out as a sub-task so it isn't missed.
3. **Deep-link on step click.** `CampaignStrip` calls `setActiveTab` via a new
    `onNavigate` prop. **Important (verified):** today the dashboard cards do
    **NOT** navigate — `Dashboard.tsx` renders static cards and holds no
    `setActiveTab`; only `App.tsx` owns `activeTab`/`setActiveTab`. So this prop
    must be threaded `App → Dashboard → CampaignStrip` (add `onNavigate` to the
    `Dashboard` props and pass `setActiveTab` where `<Dashboard>` is rendered in
    `App.tsx`). No router change.
4. **Win state unchanged** — already implemented (`KopdesBuilding` wing + banner
   at `goalTier`), now actually reachable (see §6).

---

## 5. Realistic initial account state (the "lived-in" seed)

Fix the review's biggest data gap: the account must feel used, and it must be
tier-scaled. Changes to `src/db/seed-demo.ts`.

### 5.1 Tier-scaled Chart of Accounts

Replace the single hardcoded COA with a `COA_BY_TIER` factory:
- **pemula** — thin, believable-for-4-months balance sheet: modest Kas, small
  Persediaan (matching seeded inventory value), tiny SHU, a small Utang. Total
  assets just above the tier-1 quest threshold (Rp 50 Jt) so the coop is
  legitimately "Rintisan-plus," not a Rp2.5B enterprise.
- **menengah** — mid balance sheet with a loan portfolio and 2 units.
- **lanjutan** — the current rich COA (keep as-is).

### 5.2 Seed transaction history (so features have something to show)

For `pemula`, seed a *small* but real history so Akuntansi/Statistik aren't
empty, while still leaving room for the player's own first sale/entry:
- **3–5 past journal entries** (opening balances, a pupuk purchase, member
  savings) — makes the ledger non-empty and internally consistent with the COA.
- **2–3 past POS sales** on seeded inventory (so stock, revenue, and the sales
  list look lived-in; step 3 requires a NEW sale beyond these).
- **savings ledger already seeded** (keep) — step 5 requires a NEW deposit.
- `menengah`/`lanjutan` get proportionally more history.

### 5.3 A real EWS alert to resolve (drives step 6)

Derive `pemula` health (18 / Merah) from actual data (e.g. low liquidity ratio),
and seed ONE concrete EWS finding the player can read in Act II. Resolving/
acknowledging it is step 6 and nudges health upward — the story's "you fixed it"
beat.

### 5.4 Tier-scaled news & board

- News already differs enough; add one `pemula` item referencing the Dinas
  warning to seed the stakes.
- Board stays 3 (law-minimum) for pemula; fine.

---

## 6. Progression: make +2 tiers reachable and validated

Curve reminder: levels are 10 XP wide (`leveling-data.ts`: tier 1 = 0–9,
tier 2 = 10–19, tier 3 = 20–29, **tier 4 (`produktif`) = 30–39** — verified
against `LEVELS`, NOT 40). Pemula seeds at **xp 12 → tier 2**; goal `+2` =
**tier 4 = 30 XP** (minXp of `produktif`). So the campaign must supply **≥ 18
XP** through real actions (30 − 12).

**Wire the XP sources from `docs/xp-wiring-plan.md`** and add step completion XP:

| Source | XP | In campaign |
|--------|----|----|
| `member_joined` (wired) | +5 | step 2 (register 1) |
| `trade_completed` (plan) | +3 | step 3 (first sale), repeatable |
| `weekly_active` (plan) | +1 | claimable on Beranda |
| step-complete bonus (NEW) | +5 each | 7 steps → up to +35 |

Illustrative pemula path: 12 (seed) + step bonuses (7 steps × +5 = +35) +
member(+5) + sales(+3×2 = +6) = 58 → **comfortably past 30 (tier 4)** with the
player doing ~6 real actions. **Tuning caution:** because the step-complete bonus
alone (+35) already exceeds the +18 required, a player reaches tier 4 after
roughly 4 early steps even without the member/sale actions. That makes the goal
*easily reachable* (good for a tutorial) but over-provisioned; if you want the
sale/savings steps to feel necessary, lower the per-step bonus (e.g. +3) or gate
`reach_goal` on the specific feature actions rather than raw XP. **Acceptance
requires an actual playthrough hitting tier 4 and firing the win state.** Sandbox
tiers keep their current xp and do NOT get step bonuses.

---

## 7. Content: i18n

All strings go in `campaign.steps.*` and extend `campaign.script` (EN + ID,
per AGENTS.md). Draft the Elder narration for each of the 7 beats in both
languages. Fix the DEFAULT_SCRIPT fallback to be either EN or locale-aware.

Also (housekeeping from the review): trim `demoTiers.ts` `lanjutan.features[]`
to modules the app truly exposes; update `campaign-strip-plan.md` header from
"planned — not implemented" to "shipped"; resolve full-width vs. 3-column with
`SPEC-topbar-refinement.md`; add/replace the missing
`docs/images/demo-exploration.png`.

---

## 8. File-by-file work list

| File | Change |
|------|--------|
| `src/features/Home/Dashboard/campaignQuests.ts` | **NEW** — `CampaignStep[]`, `CampaignCtx`, completion checks. |
| `src/features/Home/Dashboard/useCampaignProgress.ts` | **NEW** — hook: load/persist progress, re-check on signals, expose active step. |
| `src/features/Home/Dashboard/CampaignStrip.tsx` | Add quest ribbon + checklist; multi-beat narration; `onNavigate` prop. |
| `src/features/Home/Dashboard/Dashboard.tsx` | Add `onNavigate` prop (threaded from `App.tsx`'s `setActiveTab` — the prop does **not** exist today) + baseline counts; pass both to `CampaignStrip`. |
| `src/lib/salesEvents.ts`, `src/lib/journalEvents.ts` | **NEW** — 20-line signal mirrors of `memberEvents.ts`. |
| `src/hooks/useSales.ts` | `emitSalesChanged()` + `awardXp(trade_completed)` (per xp-wiring-plan). |
| accounting mutation hook(s) | `emitJournalChanged()`. |
| `src/data/xp-core.ts` / `src/data/xp.ts` | Add `trade_completed`, `weekly_active`, `step_complete` sources + weekly claim helper (per xp-wiring-plan). |
| `src/db/seed-demo.ts` | `COA_BY_TIER`; seed journal + sales history; derive health/EWS from data; capture baseline counts; clear progress key on reseed. |
| `src/db/news.ts` | One `pemula` "Dinas warning" news item. |
| `src/features/System/ProfileSelect/demoTiers.ts` | Trim `lanjutan.features[]`; mark pemula as "guided campaign". |
| `src/i18n/locales/{en,id}.json` | `campaign.steps.*`, extended `campaign.script`, weekly-XP keys. |
| `docs/campaign-strip-plan.md` | Fix status header + layout conflict. |

---

## 9. Acceptance criteria

- [ ] Starting `pemula` fresh: coop shows a **thin, tier-appropriate** balance
      sheet (not Rp2.5B), a non-empty ledger with 3–5 consistent entries, 2–3
      past sales, and exactly ONE red EWS finding.
- [ ] `menengah`/`lanjutan` seed richer, internally-consistent history; COA
      differs per tier.
- [ ] Beranda shows the active campaign step (title + hint + Buka button) and a
      checklist of completed steps.
- [ ] Each step completes ONLY via the real action (verified by DB/event check),
      not a fake button; completing it advances the Elder narration.
- [ ] A full pemula playthrough of the 6 actionable steps reaches **tier 4**,
      fires the win state (building wing + 🎉 banner), and plays the Act III beat.
- [ ] Reseed resets both `seen` and `progress`; the campaign replays cleanly.
- [ ] `menengah`/`lanjutan` remain free-explore (no forced steps).
- [ ] All new strings exist in EN + ID; no hardcoded UI text.
- [ ] No new DB schema, Rust command, store, or router; only `localStorage` +
      existing event signals.
- [ ] `pnpm check` and `pnpm test` pass (`xp.test.ts` updated for new sources).

---

## 10. Phasing (suggested)

- **Phase 1 (spine):** step engine + quest ribbon + multi-beat narration +
  deep-link. Steps 1–3 wired. (Delivers the "it's a campaign now" moment.)
- **Phase 2 (economy):** XP sources wired; steps 4–7; win reachable; playthrough
  tuning.
- **Phase 3 (lived-in seed):** `COA_BY_TIER`, journal/sales history, data-derived
  EWS, news.
- **Phase 4 (polish/housekeeping):** i18n pass, doc reconciliation, feature-list
  trim, README image.

Target lift after all phases: from **2.7 / 5** to a coherent, guided,
lived-in easy campaign that actually teaches the app.

---

## 11. Reviewer verification notes

**Reviewer:** senior staff engineer (design-plan feasibility/correctness pass).
**Method:** read every source file the plan cites and recomputed the math.

### 11.1 Claims verified correct (against real code)
- **Single COA for all tiers.** `src/db/seed-demo.ts:148-184` `seedDemoCoaAccounts`
  hardcodes one full 22-account set and is called for every tier (line 100); the
  comment literally says "always full set (no harm; unused accounts just sit idle)".
  Plan's "one COA for all tiers" is accurate.
- **Pemula seeds at xp 12.** `seed-demo.ts:37-41` `TIER_PROGRESSION.pemula = { xp: 12,
  health: 18, rag: "Merah" }` — confirmed.
- **Seen flag cleared on reseed.** `seed-demo.ts:49-54` removes both
  `pakde-campaign-seen:<uuid>` and the legacy global key inside
  `seedDemoCooperativeAtLevel`. Adding a `pakde-campaign-progress:<coopId>` clear
  there is feasible/consistent.
- **Members/board/savings seeded.** `seedDemoMembers` (line 380) seeds N members and
  mirrors `pokok`/`wajib` into `simpanan_anggota` (line 428); `seedDemoPengurus`
  (line 448) seeds 3 board rows. Confirmed.
- **Event-signal pattern is real and ~20 lines.** `src/lib/memberEvents.ts` and
  `src/lib/pengurusEvents.ts` are exact `Set<Listener>` + `on*/emit*` mirrors.
  `salesEvents.ts`/`journalEvents.ts` as 20-line mirrors is sound.
- **`useSales.processCheckout` has `txId` in scope.** `useSales.ts:144` declares
  `const txId = \`tx-${Date.now()}\``; plan's `awardXp(..., { txId })` placement
  (after `toast.success`, line 251) is valid.
- **`CampaignStrip` has the typewriter→scene machine + per-coop seen flag.**
  `CampaignStrip.tsx:25-34,73-113` confirm both; `seenKeyFor(coopId)` matches the
  plan's assumptions.
- **Tables for completion checks exist.** Confirmed in `src/db/coopDb.ts`:
  `sales_transactions` (line 320), `journal_entries` (line 185),
  `simpanan_anggota` (line 156), `coa_accounts` (line 173). `countSales`,
  `countJournalEntries`, `countSavingsDeposits` are all derivable. (`coa_accounts`
  also has `is_active` — `Statistics.tsx:74` uses it — no conflict.)

### 11.2 Corrections made in place
1. **XP tier boundary (CRITICAL math fix).** §6 said "tier 4 = 40 XP" and "needs
   ≥28 XP". Verified against `leveling-data.ts`: `produktif` (tier 4) is
   `minXp: 30, maxXp: 39` — **tier 4 = 30 XP, not 40.** Goal needs only **≥18 XP**
   (30 − 12). Rewrote §6 curve reminder and the illustrative path.
2. **XP overshoot flagged.** With `step_complete` = +5 × 7 steps = +35, the bonus
   alone (35) exceeds the required +18, so tier 4 is reachable after ~4 early steps
   even without member/sale actions. Added a tuning caution: either lower the
   per-step bonus or gate `reach_goal` on the feature actions, not just raw XP.
3. **Navigation claim corrected.** §4.3 / work list said dashboard cards "already
   do this" deep-link. VERIFIED FALSE: `Dashboard.tsx` renders static cards and
   owns no `setActiveTab`; only `App.tsx:115` has `setActiveTab`. Rewrote §4.3 and
   the `Dashboard.tsx` work-list row to require threading
   `onNavigate` `App → Dashboard → CampaignStrip`.
4. **Multi-beat replay feasibility noted.** §4.2 now flags that `CampaignStrip`'s
   single permanent `seen` boolean must be reworked to a per-step narrated index
   (keeping first-visit gating).

### 11.3 Feasibility risks / open items
- **`xp-core.ts` currently only has `member_joined`.** The `trade_completed` /
  `weekly_active` / `step_complete` sources are NOT present yet. The plan treats
  them as "per xp-wiring-plan" (to be added). Note: `xp-wiring-plan.md` itself
  claims `xp.test.ts` asserts keys `["member_joined","member_verified",
  "weekly_active","trade_completed"]`, but the actual `xp.test.ts` asserts exactly
  `["member_joined"]` and `xp-core.ts` has only that one. Cross-doc drift — the
  easy-plan's §9 acceptance "(`xp.test.ts` updated for new sources)" is correct,
  but the companion plan's test contract is stale. No code break, just flag the
  test will need updating when sources land.
- **`step 1 (welcome)` completion check is weakest.** `dialogue Act-I beats seen`
  is a localStorage flag, not a DB read — consistent with "no fake button" only
  because the dialogue is the tutorial itself. Acceptable, but it's the one step
  not backed by a real data mutation.
- **Phasing is sound.** Spine → economy → seed → polish ordering is low-risk;
  Phase 3 (lived-in seed) is the largest lift but isolated to `seed-demo.ts`.

### 11.4 Recomputed XP math (pemula)
```
seed xp                         = 12   (tier 2, pemula)
required for tier 4 (produktif) = 30   (minXp of produktif, verified)
gap to close                    = 18 XP

sources (per plan §6):
  step_complete bonus  x7      = +35  (EXCEEDS gap alone)
  member_joined        x1      = +5
  trade_completed      x2      = +6
  weekly_active (optional) x1  = +1

max path  = 12 + 35 + 5 + 6 + 1 = 59  -> tier 6, well past tier 4
min (steps only, no sale/member) = 12 + 35 = 47 -> tier 5
conclusion: tier 4 (30) is reached after ~4 of the 7 step bonuses.
```

### 11.5 Scores (1–5)
| Dimension | Score | Note |
|-----------|-------|------|
| Completeness | 4 | Missing `onNavigate` threading detail + seen-flag rework sub-task (now added). |
| Technical feasibility | 4 | All claims check out against real code; only the navigation/seen-flag rework was under-specified. |
| Correctness of claims | 3 | Tier-4 = 40 (wrong, is 30) and "dashboard cards already navigate" (false) were material errors; now fixed. |
| Clarity | 5 | Well-structured, tables, phasing clear. |
| Alignment to goal | 5 | Strongly guides users through core features via real actions. |

**Weighted overall ≈ 4.2 / 5** (feasibility 30%, correctness 25%, completeness
15%, alignment 20%, clarity 10%). The plan is sound and implementable; the two
corrected claims were the main defects. After fixes it is ready to implement.
