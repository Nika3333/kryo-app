import { ChevronLeft, ChevronRight, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { DailyLogsResponse, FoodItem, ScreenId } from '../types';
import { APP_VERSION } from '../version';
import { FoodBadge } from './FoodBadge';

interface HomeScreenProps {
  daily: DailyLogsResponse;
  onNavigate: (screen: ScreenId) => void;
  onQuickLogFood: (food: FoodItem) => void;
  onDeleteMeal: (id: string) => void;
  onChangeDate: (deltaDays: number) => void;
}

export function HomeScreen({
  daily,
  onNavigate,
  onQuickLogFood,
  onDeleteMeal,
  onChangeDate
}: HomeScreenProps) {
  const { targets, totals, remaining, meals, recommended, date } = daily;

  const pctKcal = Math.min(100, Math.round((totals.kcal / Math.max(1, targets.kcal)) * 100));
  const pctP = Math.min(100, Math.round((totals.protein / Math.max(1, targets.protein)) * 100));
  const pctC = Math.min(100, Math.round((totals.carbs / Math.max(1, targets.carbs)) * 100));
  const pctF = Math.min(100, Math.round((totals.fat / Math.max(1, targets.fat)) * 100));

  const formattedDate = new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric'
  }).toUpperCase();

  return (
    <div className="p-4 pb-6 space-y-4 bg-frost min-h-full">
      {/* Top Header & TDEE Badge */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-obsidian flex items-center justify-center text-cobalt-ice">
            <i className="ph-duotone ph-snowflake text-lg" />
          </div>
          <div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => onChangeDate(-1)}
                aria-label="Previous day"
                className="w-5 h-5 rounded-md hover:bg-slate-200/70 flex items-center justify-center text-slate-500"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 leading-none">
                {formattedDate}
              </span>
              <button
                onClick={() => onChangeDate(1)}
                aria-label="Next day"
                className="w-5 h-5 rounded-md hover:bg-slate-200/70 flex items-center justify-center text-slate-500"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <span className="ml-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[9px] font-mono font-bold text-slate-500 leading-none">
                v{APP_VERSION}
              </span>
            </div>
            <h2 className="text-lg font-extrabold tracking-tight text-obsidian leading-tight">
              {date === new Date().toISOString().slice(0, 10) ? 'Today’s Summary' : 'Daily Summary'}
            </h2>
          </div>
        </div>
        <button
          onClick={() => onNavigate('analytics')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border-[1.5px] border-slate-200 hover:border-cobalt transition shadow-2xs"
        >
          <i className="ph-duotone ph-fire text-cobalt text-sm" />
          <span className="text-xs font-mono font-bold text-obsidian">
            {targets.tdee.toLocaleString()} <span className="text-cobalt font-semibold">TDEE</span>
          </span>
        </button>
      </div>

      {/* ZONE A: DARK OBSIDIAN HERO CALORIE & MACRO CARD */}
      <div className="hero-obsidian-card p-5 space-y-5 shadow-lg">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-cobalt-ice font-semibold">
              Remaining Budget
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-4xl font-extrabold font-mono tracking-tight text-white">
                {remaining.kcal}
              </span>
              <span className="text-xs font-mono text-slate-400">/ {targets.kcal} kcal</span>
            </div>
            <div className="mt-2 inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-mono text-slate-200">
              <span>
                Eaten: <strong className="text-white">{totals.kcal}</strong>
              </span>
              <span className="text-white/30">|</span>
              <span>
                Left: <strong className="text-cobalt-ice">{remaining.kcal}</strong>
              </span>
            </div>
          </div>

          {/* Conic Progress Ring */}
          <div
            className="relative w-20 h-20 rounded-full flex items-center justify-center shrink-0"
            style={{
              background: `conic-gradient(#00C2FF 0% ${pctKcal * 0.5}%, #1D63FF ${pctKcal}%, rgba(255,255,255,0.12) ${pctKcal}% 100%)`
            }}
          >
            <div className="w-16 h-16 rounded-full bg-obsidian flex flex-col items-center justify-center">
              <span className="text-sm font-mono font-extrabold text-white leading-none">
                {pctKcal}%
              </span>
              <span className="text-[9px] font-mono text-slate-400 uppercase mt-0.5">GOAL</span>
            </div>
          </div>
        </div>

        {/* Distinct 3-Column Macro Pill Bars */}
        <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-white/10">
          <div className="p-2.5 rounded-xl bg-white/[0.06] space-y-1.5">
            <div className="flex justify-between items-center text-[11px] font-mono">
              <span className="text-cobalt-ice font-bold">PROTEIN</span>
              <span className="text-white font-semibold">{Math.round(totals.protein)}g</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div className="h-full rounded-full bg-cobalt" style={{ width: `${pctP}%` }} />
            </div>
            <div className="text-[10px] font-mono text-slate-400 text-right">of {targets.protein}g</div>
          </div>

          <div className="p-2.5 rounded-xl bg-white/[0.06] space-y-1.5">
            <div className="flex justify-between items-center text-[11px] font-mono">
              <span className="text-blue-300 font-bold">CARBS</span>
              <span className="text-white font-semibold">{Math.round(totals.carbs)}g</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div className="h-full rounded-full bg-cobalt-ice" style={{ width: `${pctC}%` }} />
            </div>
            <div className="text-[10px] font-mono text-slate-400 text-right">of {targets.carbs}g</div>
          </div>

          <div className="p-2.5 rounded-xl bg-white/[0.06] space-y-1.5">
            <div className="flex justify-between items-center text-[11px] font-mono">
              <span className="text-slate-300 font-bold">FAT</span>
              <span className="text-white font-semibold">{Math.round(totals.fat)}g</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div className="h-full rounded-full bg-white" style={{ width: `${pctF}%` }} />
            </div>
            <div className="text-[10px] font-mono text-slate-400 text-right">of {targets.fat}g</div>
          </div>
        </div>
      </div>

      {/* ZONE B: RECOMMENDED MEALS (FROM VERIFIED DB) + ASK AI NUTRITION COACH */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div>
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-500">
              Recommended Meals
            </h3>
            <span className="text-[10px] font-mono text-slate-400">
              Matched from Verified DB · {remaining.protein}g P left
            </span>
          </div>
          <button
            onClick={() => onNavigate('ai-coach')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-obsidian text-white hover:bg-obsidian-slate transition shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5 text-cobalt-ice" />
            <span className="text-[11px] font-bold">Ask AI</span>
          </button>
        </div>

        <div className="flex gap-2.5 overflow-x-auto pb-1 phone-scroll">
          {recommended.map(food => (
            <div
              key={food.id}
              className="segment-card p-3 min-w-[205px] max-w-[205px] shrink-0 flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <FoodBadge art={food.art} sizeClass="w-10 h-10" iconSize="text-xl" />
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-cobalt-tint text-cobalt uppercase">
                  {food.brand.split(' ')[0]} DB
                </span>
              </div>
              <div>
                <div className="text-xs font-bold text-obsidian line-clamp-1">{food.name}</div>
                <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                  {food.serving} · <strong className="text-cobalt">P {food.p}g</strong> · C {food.c}g
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-xs font-mono font-extrabold text-obsidian">
                  {food.kcal} <span className="text-[10px] font-normal text-slate-400">kcal</span>
                </span>
                <button
                  onClick={() => onQuickLogFood(food)}
                  className="px-2.5 py-1 rounded-lg bg-cobalt text-white text-[11px] font-bold hover:bg-cobalt-deep transition flex items-center gap-1"
                >
                  <Plus className="w-3 h-3 stroke-[2.5]" />
                  <span>Log</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ZONE C: SEPARATED HIGH-CLARITY MEAL TIMELINE CARDS */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-500">
            Logged Meals
          </h3>
          <span className="text-[11px] font-mono font-semibold text-cobalt">
            {meals.length} Entries
          </span>
        </div>

        <div className="space-y-2.5">
          {meals.length === 0 ? (
            <div className="segment-card p-6 text-center space-y-2">
              <p className="text-xs font-bold text-obsidian">No meals logged yet today</p>
              <button
                onClick={() => onNavigate('add-meal')}
                className="px-4 py-2 rounded-xl bg-cobalt text-white text-xs font-bold"
              >
                Add First Meal
              </button>
            </div>
          ) : (
            meals.map(meal => (
              <div
                key={meal.id}
                className="segment-card p-3 flex items-center justify-between gap-2.5 group"
              >
                <FoodBadge art={meal.art} sizeClass="w-12 h-12" iconSize="text-2xl" />

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-obsidian text-white">
                      {meal.time}
                    </span>
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-cobalt-tint text-cobalt">
                      {meal.source}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-obsidian truncate">{meal.name}</div>
                  <div className="flex items-center gap-1 text-[10px] font-mono flex-wrap">
                    <span className="px-1.5 py-0.5 rounded bg-frost text-slate-600 font-semibold">
                      {meal.grams}g
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-cobalt-soft text-cobalt font-bold">
                      P {meal.p}g
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-frost text-obsidian font-semibold">
                      C {meal.c}g
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-frost text-slate-600 font-semibold">
                      F {meal.f}g
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-2 border-l border-slate-100">
                  <div className="text-right">
                    <div className="text-base font-mono font-extrabold text-obsidian">{meal.kcal}</div>
                    <div className="text-[10px] font-mono text-slate-400 uppercase">kcal</div>
                  </div>
                  <button
                    onClick={() => onDeleteMeal(meal.id)}
                    title="Remove entry"
                    className="w-7 h-7 rounded-lg text-slate-300 hover:text-obsidian hover:bg-frost flex items-center justify-center transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
