// ── Easy-campaign quest, rendered inside the "Main quest" card ──
//
// Shows the single active step (title + hint + deep-link) plus a checklist of
// completed steps. Replaces the level-derived quest list while the pemula demo
// is in its guided campaign (Dashboard forces the legacy list empty in that
// mode).

import { CheckCircleIcon } from "@phosphor-icons/react";
import type { TFunction } from "i18next";
import type { CampaignProgress } from "./useCampaignProgress";
import type { TabId } from "@/features/System/moduleUnlock";

interface CampaignQuestCardProps {
  campaign: CampaignProgress;
  onNavigate?: (tab: TabId) => void;
  t: TFunction;
}

export default function CampaignQuestCard({ campaign, onNavigate, t }: CampaignQuestCardProps) {
  const { activeStep, completedIds, steps } = campaign;

  if (!activeStep) {
    return (
      <div className="space-y-2">
        <p className="text-xxs font-semibold text-emerald-400 text-center py-1">
          {t("campaign.done", "🎉 kampanye selesai")}
        </p>
        {completedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {steps.map((s) =>
              completedIds.includes(s.id) ? (
                <span
                  key={s.id}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xxxs font-semibold text-emerald-300 border border-emerald-500/30"
                >
                  <CheckCircleIcon weight="fill" className="h-3 w-3" />
                  {t(`campaign.steps.${s.titleKey}`, s.id)}
                </span>
              ) : null,
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-amber-400/25 bg-amber-500/5 px-3 py-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xxxs font-bold uppercase tracking-wider text-amber-300 border border-amber-500/30">
                {t("campaign.quest", "Misi")} {t("campaign.act", "· Act")} {activeStep.act}
              </span>
              <span className="truncate text-xs font-semibold text-amber-100">
                {t(`campaign.steps.${activeStep.titleKey}`, activeStep.id)}
              </span>
            </div>
            <p className="mt-1 text-xxxs text-slate-300/90">{t(`campaign.steps.${activeStep.hintKey}`, "")}</p>
          </div>
          <button
            onClick={() => onNavigate?.(activeStep.target)}
            data-sfx="ignore"
            className="shrink-0 rounded-xl bg-linear-to-r from-amber-500 to-orange-600 px-3 py-2 text-xxs font-bold text-white shadow-lg shadow-amber-950/50 transition-all hover:scale-105 hover:from-amber-400 hover:to-orange-500 active:scale-95 cursor-pointer"
          >
            {t("campaign.open", "➜ Buka")}
          </button>
        </div>
      </div>

      {completedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/40 pt-2">
          {steps.map((s) =>
            completedIds.includes(s.id) ? (
              <span
                key={s.id}
                className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xxxs font-semibold text-emerald-300 border border-emerald-500/30"
              >
                <CheckCircleIcon weight="fill" className="h-3 w-3" />
                {t(`campaign.steps.${s.titleKey}`, s.id)}
              </span>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}
