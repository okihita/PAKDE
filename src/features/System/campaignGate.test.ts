import { describe, it, expect, afterEach, beforeAll } from "vitest";
import { isEasyCampaign, isTabAllowed, EASY_CAMPAIGN_BASE_TABS, getActiveDemoTier } from "./campaignGate";
import { isTabUnlocked, TABS_LEVEL_REQUIREMENTS, type TabId } from "./moduleUnlock";

const ALL_TABS = Object.keys(TABS_LEVEL_REQUIREMENTS) as TabId[];
const REAL = { is_demo: 0 };
const DEMO = { is_demo: 1 };

// The vitest environment is node (no DOM), so provide a tiny in-memory
// localStorage the way the gate reads/writes the demo-tier key.
beforeAll(() => {
  if (typeof globalThis.localStorage === "undefined") {
    const store = new Map<string, string>();
    globalThis.localStorage = {
      getItem: (k: string) => (store.has(k) ? (store.get(k) ?? null) : null),
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    } as Storage;
  }
});

afterEach(() => {
  localStorage.removeItem("pakde-demo-tier");
});

describe("isEasyCampaign", () => {
  it("is true only for a demo coop at the pemula tier", () => {
    expect(isEasyCampaign(DEMO, "pemula")).toBe(true);
  });

  it("is false for demo coops at other tiers (sandboxes)", () => {
    expect(isEasyCampaign(DEMO, "menengah")).toBe(false);
    expect(isEasyCampaign(DEMO, "lanjutan")).toBe(false);
  });

  it("is false for real coops regardless of tier", () => {
    expect(isEasyCampaign(REAL, "pemula")).toBe(false);
    expect(isEasyCampaign(null, "pemula")).toBe(false);
    expect(isEasyCampaign(undefined, "pemula")).toBe(false);
  });

  it("reads the tier from localStorage when not passed", () => {
    localStorage.setItem("pakde-demo-tier", "pemula");
    expect(isEasyCampaign(DEMO)).toBe(true);
    localStorage.setItem("pakde-demo-tier", "lanjutan");
    expect(isEasyCampaign(DEMO)).toBe(false);
  });
});

describe("getActiveDemoTier", () => {
  it("returns null for unset or invalid values", () => {
    expect(getActiveDemoTier()).toBeNull();
    localStorage.setItem("pakde-demo-tier", "bogus");
    expect(getActiveDemoTier()).toBeNull();
  });

  it("returns the stored valid tier", () => {
    localStorage.setItem("pakde-demo-tier", "menengah");
    expect(getActiveDemoTier()).toBe("menengah");
  });
});

describe("isTabAllowed — non-campaign regression (must equal isTabUnlocked)", () => {
  const scores = [0, 10, 30, 50, 80, 100];

  it("matches isTabUnlocked for a REAL coop across all tabs and scores", () => {
    for (const tab of ALL_TABS) {
      for (const s of scores) {
        expect(isTabAllowed(tab, REAL, s, null)).toBe(isTabUnlocked(tab, s));
      }
    }
  });

  it("matches isTabUnlocked for a DEMO sandbox (menengah/lanjutan)", () => {
    for (const tier of ["menengah", "lanjutan"] as const) {
      for (const tab of ALL_TABS) {
        for (const s of scores) {
          expect(isTabAllowed(tab, DEMO, s, tier)).toBe(isTabUnlocked(tab, s));
        }
      }
    }
  });

  it("treats a null profile as non-campaign (pass-through)", () => {
    for (const tab of ALL_TABS) {
      expect(isTabAllowed(tab, null, 100, null)).toBe(isTabUnlocked(tab, 100));
    }
  });
});

describe("isTabAllowed — easy campaign lockdown (demo + pemula)", () => {
  // With high xp so moduleUnlock never masks the campaign decision.
  const XP = 100;

  it("allows exactly the base tabs", () => {
    for (const tab of EASY_CAMPAIGN_BASE_TABS) {
      expect(isTabAllowed(tab, DEMO, XP, "pemula")).toBe(true);
    }
  });

  it("locks every non-base module tab", () => {
    const locked = ALL_TABS.filter((t) => !EASY_CAMPAIGN_BASE_TABS.includes(t));
    for (const tab of locked) {
      expect(isTabAllowed(tab, DEMO, XP, "pemula")).toBe(false);
    }
    // sanity: real business modules are indeed locked
    expect(isTabAllowed("sales", DEMO, XP, "pemula")).toBe(false);
    expect(isTabAllowed("accounting", DEMO, XP, "pemula")).toBe(false);
    expect(isTabAllowed("units", DEMO, XP, "pemula")).toBe(false);
  });

  it("keeps home + anggota (member + committee) reachable", () => {
    expect(isTabAllowed("home", DEMO, XP, "pemula")).toBe(true);
    expect(isTabAllowed("anggota", DEMO, XP, "pemula")).toBe(true);
  });

  it("still respects the moduleUnlock floor for base tabs at low xp", () => {
    // All base tabs have a 0 requirement, so they stay allowed even at xp 0.
    for (const tab of EASY_CAMPAIGN_BASE_TABS) {
      expect(isTabAllowed(tab, DEMO, 0, "pemula")).toBe(true);
    }
  });
});
