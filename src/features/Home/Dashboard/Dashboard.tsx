import { useState, useEffect, useMemo, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CheckCircleIcon, CircleIcon, PlusIcon } from "@phosphor-icons/react";

import CalendarWidget from "./DashboardCalendar";
import CampaignStrip from "./CampaignStrip";
import CampaignQuestCard from "./CampaignQuestCard";
import { useCampaignProgress } from "./useCampaignProgress";
import MessageWidget from "./MessageWidget";
import { getCurrentLevel, type LevelDef } from "@/data/leveling";
import { countActivePengurus } from "@/hooks/usePengurus";
import { onPengurusChanged } from "@/lib/pengurusEvents";
import type { TabId } from "@/features/System/moduleUnlock";
import "./Dashboard.css";

interface Todo {
  id: string;
  text: string;
  done: boolean;
}

// In the easy campaign's initial state the "Tugas Utama" (main quest) card
// stays visible but renders an empty state — its level-derived subgoals
// reference modules that are locked down by the campaign gate, and the guided
// step engine (campaign plan) fills this role later. Real coops and the
// menengah/lanjutan sandboxes keep the full quest list.
const CAMPAIGN_CARDS = ["mainQuest", "tasks", "calendar"] as const;

// ── Helpers ───────────────────────────────────────────────────────

function useTodoList(key: string, defaults: Todo[] = []) {
  const [items, setItems] = useState<Todo[]>(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) return JSON.parse(saved);
      return defaults;
    } catch {
      return defaults;
    }
  });

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(items));
  }, [items, key]);

  const addItem = (text: string) => {
    setItems((prev) => [...prev, { id: crypto.randomUUID(), text, done: false }]);
  };
  const toggleItem = (id: string) => {
    setItems((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  };
  const removeDone = () => {
    setItems((prev) => prev.filter((t) => !t.done));
  };
  const doneCount = items.filter((t) => t.done).length;

  // Display view: undone first (in stored order), done pushed to the bottom.
  // Non-destructive — the stored array keeps manual order within each group.
  const sortedItems = [...items.filter((t) => !t.done), ...items.filter((t) => t.done)];

  return { items, sortedItems, addItem, toggleItem, removeDone, doneCount };
}

// ── Main quest (reflects the cooperative's actual level quests) ──
//
// Unlike daily/weekly todos, the main quest list is derived from the real
// leveling subgoals for the cooperative's current level (keyed on xp), not
// hardcoded suggestions. The user's checked-off progress is persisted per
// quest id so it survives reloads and harmlessly drops when the level changes.

const MAIN_QUEST_DONE_KEY = "pakde-mainquest-done";

function useMainQuests(level: LevelDef, autoDone: Set<string>) {
  const questIds = level.aspects.flatMap((a) => a.quests.map((q) => q.id));

  const [doneMap, setDoneMap] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(MAIN_QUEST_DONE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem(MAIN_QUEST_DONE_KEY, JSON.stringify(doneMap));
  }, [doneMap]);

  // Quests satisfied by live data (e.g. "Struktur pengurus minimal 3 orang"
  // once at least 3 board positions are filled) are shown done regardless of
  // the manual toggle — the cooperative genuinely meets the subgoal.
  const items: Todo[] = questIds.map((id) => ({ id, text: id, done: !!doneMap[id] || autoDone.has(id) }));
  const toggleItem = (id: string) => setDoneMap((m) => ({ ...m, [id]: !m[id] }));
  const removeDone = () =>
    setDoneMap((m) => {
      const next = { ...m };
      for (const id of questIds) if (next[id]) delete next[id];
      return next;
    });
  const doneCount = items.filter((i) => i.done).length;

  return { items, toggleItem, removeDone, doneCount };
}

// ── Main ──────────────────────────────────────────────────────────

export default function Dashboard({
  xp = 0,
  coopId,
  onNavigate,
  easyCampaign = false,
}: {
  xp?: number;
  coopId: string;
  easyCampaign?: boolean;
  onNavigate?: (tab: TabId) => void;
}) {
  const { t } = useTranslation();

  const currentLevel = getCurrentLevel(xp);

  const daily = useTodoList("pakde-todos-daily");
  const weekly = useTodoList("pakde-todos-weekly");

  // Live readiness: the governance quest "Struktur pengurus minimal 3 orang"
  // is satisfied once at least 3 board positions are filled. Re-checked on
  // mount and whenever the Board tab mutates a position (via the shared signal).
  const [pengurusReady, setPengurusReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const refresh = () =>
      countActivePengurus()
        .then((n) => {
          if (alive) setPengurusReady(n >= 3);
        })
        .catch(() => {});
    refresh();
    const unsubscribe = onPengurusChanged(() => {
      if (alive) refresh();
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  const autoDone = useMemo(
    () => (pengurusReady ? new Set(["Struktur pengurus minimal 3 orang"]) : new Set<string>()),
    [pengurusReady],
  );
  const main = useMainQuests(currentLevel, autoDone);

  // Easy-campaign step engine (Phase 2). Renders the guided quest inside the
  // "Main quest" card when the coop is the pemula demo.
  const campaign = useCampaignProgress(easyCampaign, xp, currentLevel.tier, Math.min(10, currentLevel.tier + 2));

  const [tab, setTab] = useState<"daily" | "weekly">("daily");
  const [newTask, setNewTask] = useState("");

  const activeList = tab === "daily" ? daily : weekly;

  const handleAdd = () => {
    const text = newTask.trim();
    if (!text) return;
    activeList.addItem(text);
    setNewTask("");
  };

  // In the easy campaign the "Tugas Utama" card stays visible but starts empty —
  // its level-derived subgoals point at locked modules, so we surface an empty
  // state rather than a misleading quest list.
  const mainItems = easyCampaign ? [] : main.items;
  const mainDoneCount = easyCampaign ? 0 : main.doneCount;

  const cardContents: Record<string, React.ReactNode> = {
    mainQuest: (
      <Card className="bg-card border-border text-foreground hover-glow-card">
        <CardHeader className="p-0 space-y-0 relative border-b border-border/40">
          <div className="relative overflow-hidden rounded-t-xl px-3 h-11 flex items-center justify-between shrink-0">
            <div
              className="absolute inset-0 bg-cover bg-left bg-no-repeat pointer-events-none opacity-30 dark:opacity-40 transition-opacity [transform:scaleX(-1)]"
              style={{ backgroundImage: 'url("/banners/mainquest-banner.webp")' }}
            />
            <div className="absolute inset-0 bg-linear-to-l from-card/85 via-card/50 to-transparent pointer-events-none z-1" />
            <div className="relative z-10 flex items-center justify-between w-full">
              <CardTitle className="text-xs tracking-widest text-muted-foreground uppercase flex items-center gap-2">
                <CheckCircleIcon className="h-3 w-3 text-success" />
                {t("home.todoMain")}
                <span
                  className={`ml-1 px-1.5 py-0.5 rounded text-xxxs ${currentLevel.bgClass} ${currentLevel.textClass}`}
                >
                  {currentLevel.labelId}
                </span>
              </CardTitle>
              {mainDoneCount > 0 && (
                <button
                  onClick={main.removeDone}
                  className="text-xxxs text-muted-foreground hover:text-foreground transition-colors"
                >
                  {t("home.clearDone", { n: mainDoneCount })}
                </button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-3 space-y-2">
          {easyCampaign ? (
            <CampaignQuestCard campaign={campaign} onNavigate={onNavigate} t={t} />
          ) : (
            <>
              {/* Progress summary pill */}
              <div className="flex items-center justify-between bg-secondary/50 px-2 py-1 rounded text-xxxs">
                <span className="text-muted-foreground font-medium">{t("home.questProgress")}</span>
                <span className="font-semibold text-foreground">
                  {mainDoneCount}/{mainItems.length} {t("home.completed")}
                </span>
              </div>
              <div className="space-y-1 max-h-64 overflow-y-auto">
                {mainItems.length === 0 && (
                  <p className="text-xxs text-muted-foreground text-center py-4">{t("home.noTasks")}</p>
                )}
                {mainItems.map((todo) => (
                  <div
                    key={todo.id}
                    className="flex items-center gap-2 py-1.5 px-2 rounded hover:bg-secondary cursor-pointer group"
                    onClick={() => main.toggleItem(todo.id)}
                  >
                    {todo.done ? (
                      <CheckCircleIcon className="h-3.5 w-3.5 text-brand shrink-0" />
                    ) : (
                      <CircleIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0 group-hover:text-foreground transition-colors" />
                    )}
                    <span className={`text-xs ${todo.done ? "text-muted-foreground line-through" : "text-foreground"}`}>
                      {todo.text}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    ),
    tasks: (
      <Card className="bg-card border-border text-foreground hover-glow-card">
        <CardHeader className="p-0 space-y-0 relative border-b border-border/40">
          <div className="relative overflow-hidden rounded-t-xl px-3 h-11 flex items-center justify-between shrink-0">
            <div
              className="absolute inset-0 bg-cover bg-left bg-no-repeat pointer-events-none opacity-30 dark:opacity-40 transition-opacity [transform:scaleX(-1)]"
              style={{ backgroundImage: 'url("/banners/tasks-banner.webp")' }}
            />
            <div className="absolute inset-0 bg-linear-to-l from-card/85 via-card/50 to-transparent pointer-events-none z-1" />
            <div className="relative z-10 flex items-center justify-between w-full">
              <CardTitle className="text-xs tracking-widest text-muted-foreground uppercase flex items-center gap-2">
                <CheckCircleIcon className="h-3 w-3 text-success" />
                {tab === "daily" ? t("home.todo") : t("home.todoWeekly")}
              </CardTitle>
              {activeList.doneCount > 0 && (
                <button
                  onClick={activeList.removeDone}
                  className="text-xxxs text-muted-foreground hover:text-foreground transition-colors"
                >
                  {t("home.clearDone", { n: activeList.doneCount })}
                </button>
              )}
            </div>
          </div>
          {/* Controls sub-row below title illustration */}
          <div className="p-2.5 bg-card/50 border-t border-border/20">
            <div className="flex items-center gap-1 bg-secondary/60 p-0.5 rounded-md text-xxxs">
              <button
                onClick={() => setTab("daily")}
                className={`flex-1 py-1 px-1.5 rounded font-medium transition-all flex items-center justify-center gap-1 ${
                  tab === "daily"
                    ? "bg-card text-foreground shadow-xs font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{t("home.daily")}</span>
              </button>
              <button
                onClick={() => setTab("weekly")}
                className={`flex-1 py-1 px-1.5 rounded font-medium transition-all flex items-center justify-center gap-1 ${
                  tab === "weekly"
                    ? "bg-card text-foreground shadow-xs font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{t("home.weekly")}</span>
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {tab === "daily" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAdd();
              }}
              className="flex gap-2"
            >
              <Input
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder={t("home.addTodo")}
                className="flex-1 bg-input border-border text-xs h-8 text-foreground placeholder:text-muted-foreground"
              />
              <Button type="submit" size="icon" className="h-8 w-8 bg-brand hover:bg-brand text-brand-foreground">
                <PlusIcon className="h-3.5 w-3.5" />
              </Button>
            </form>
          )}
          <div className="space-y-1 max-h-64 overflow-y-auto">
            {activeList.items.length === 0 && (
              <p className="text-xxs text-muted-foreground text-center py-4">{t("home.noTasks")}</p>
            )}
            {activeList.sortedItems.map((todo) => (
              <div
                key={todo.id}
                className="flex items-center gap-2 py-1.5 px-2 rounded hover:bg-secondary cursor-pointer group"
                onClick={() => activeList.toggleItem(todo.id)}
              >
                {todo.done ? (
                  <CheckCircleIcon className="h-3.5 w-3.5 text-brand shrink-0" />
                ) : (
                  <CircleIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0 group-hover:text-foreground transition-colors" />
                )}
                <span className={`text-xs ${todo.done ? "text-muted-foreground line-through" : "text-foreground"}`}>
                  {todo.text}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    ),
    calendar: <CalendarWidget t={t} />,
  };

  // Helper for responsive message rail collapse with a hard viewport safety floor (< 1200px).
  const computeMessageCollapsed = useCallback((width: number, userPref: string | null): boolean => {
    if (width < 1200) return true;
    if (userPref !== null) return userPref === "true";
    return width < 1400;
  }, []);

  const [messageCollapsed, setMessageCollapsed] = useState<boolean>(() => {
    const userPref = typeof window !== "undefined" ? localStorage.getItem("pakde-message-collapsed") : null;
    const width = typeof window !== "undefined" ? window.innerWidth : 1600;
    if (width < 1200) return true;
    if (userPref !== null) return userPref === "true";
    return width < 1400;
  });

  useEffect(() => {
    const handleResize = () => {
      const userPref = localStorage.getItem("pakde-message-collapsed");
      setMessageCollapsed(computeMessageCollapsed(window.innerWidth, userPref));
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [computeMessageCollapsed]);

  const toggleMessageCollapse = useCallback(() => {
    setMessageCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("pakde-message-collapsed", String(next));
      return next;
    });
  }, []);

  useEffect(() => {
    const handleToggleEvent = (e: Event) => {
      const custom = e as CustomEvent<{ collapse?: boolean }>;
      if (custom.detail?.collapse !== undefined) {
        setMessageCollapsed(custom.detail.collapse);
        localStorage.setItem("pakde-message-collapsed", String(custom.detail.collapse));
      } else {
        toggleMessageCollapse();
      }
    };
    window.addEventListener("pakde:toggle-message", handleToggleEvent);
    return () => window.removeEventListener("pakde:toggle-message", handleToggleEvent);
  }, [toggleMessageCollapse]);

  return (
    <div className="flex h-[calc(100%+3rem)] -m-6 overflow-hidden">
      {/* ── Left workspace: campaign strip + campaign cards ── */}
      <div className="flex-1 min-w-0 overflow-y-auto p-6 brand-scroll space-y-4">
        <CampaignStrip xp={xp} pengurusReady={pengurusReady} easyCampaign={easyCampaign} />

        {/* Fixed campaign row: stacks vertically on <2xl screens so tasks & calendar remain spacious. */}
        <div className="grid grid-cols-1 2xl:grid-cols-3 gap-4 auto-rows-min">
          {CAMPAIGN_CARDS.map((id) => (
            <div key={id}>{cardContents[id]}</div>
          ))}
        </div>
      </div>

      {/* ── Right snapped Message Sidebar (flush to right border, w-80 <-> w-12) ── */}
      <aside
        className={`border-l border-border bg-sidebar shrink-0 h-full select-none ${
          messageCollapsed ? "w-12 overflow-visible" : "w-80 overflow-hidden"
        }`}
      >
        <MessageWidget coopId={coopId} isCollapsed={messageCollapsed} onToggleCollapse={toggleMessageCollapse} />
      </aside>
    </div>
  );
}
