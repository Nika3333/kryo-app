import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { DailyLogsResponse, FoodItem, ScreenId, WeeklyDaySummary } from '../types';
import { APP_VERSION } from '../version';
import { FoodBadge } from './FoodBadge';

interface HomeScreenProps {
  daily: DailyLogsResponse;
  weekDays: WeeklyDaySummary[];
  onNavigate: (screen: ScreenId) => void;
  onQuickLogFood: (food: FoodItem) => void;
  onDeleteMeal: (id: string) => void;
  onSelectDate: (date: string) => void;
}

export function HomeScreen({
  daily,
  weekDays,
  onNavigate,
  onQuickLogFood,
  onDeleteMeal,
  onSelectDate
}: HomeScreenProps) {
  const { targets, totals, remaining, meals, recommended, date } = daily;
  const [expandedDayDetail, setExpandedDayDetail] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);
  const isToday = date === todayStr;

  const pctKcal = Math.min(100, Math.round((totals.kcal / Math.max(1, targets.kcal)) * 100));
  const pctP = Math.min(100, Math.round((totals.protein / Math.max(1, targets.protein)) * 100));
  const pctC = Math.min(100, Math.round((totals.carbs / Math.max(1, targets.carbs)) * 100));
  const pctF = Math.min(100, Math.round((totals.fat / Math.max(1, targets.fat)) * 100));

  const titleLabel = isToday
    ? 'Today'
    : new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });

  const handleDayPress = (dayDate: string) => {
    if (dayDate === date) {
      setExpandedDayDetail(prev => !prev);
    } else {
      setExpandedDayDetail(true);
      onSelectDate(dayDate);
    }
  };

  return (
    <div className="p-4 pb-6 space-y-3.5 bg-frost min-h-full">
      {/* Compact iOS-Style Top Header */}
      <div className="flex items-center justify-between pt-0.5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-obsidian flex items-center justify-center text-cobalt-ice shadow-sm">
            <i className="ph-duotone ph-snowflake text-xl" />
          </div>
          <div className="flex items-baseline gap-2">
            <h2 className="text-[22px] font-extrabold tracking-tight text-obsidian leading-none">
              {titleLabel}
            </h2>
            <span className="px-1.5 py-0.5 rounded-md bg-white/90 text-[9px] font-mono font-bold text-slate-400">
              v{APP_VERSION}
            </span>
          </div>
        </div>

        <button
          onClick={() => onNavigate('analytics')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white shadow-xs active:scale-95 transition-transform duration-150"
        >
          <i className="ph-duotone ph-fire text-cobalt text-sm" />
          <span className="text-xs font-mono font-bold text-obsidian">
            {targets.tdee.toLocaleString()}
          </span>
        </button>
      </div>

      {/* 7-Day Mini Progress Ring Strip */}
      {weekDays.length > 0 && (
        <div className="grid grid-cols-7 gap-1.5 px-0.5">
          {weekDays.map(day => {
            const dObj = new Date(`${day.date}T12:00:00`);
            const weekday = dObj.toLocaleDateString('en-US', { weekday: 'narrow' });
            const dayNum = dObj.getDate();
            const active = day.date === date;
            const hasData = day.mealCount > 0 && day.kcal > 0;
            const ringBg = hasData
              ? `conic-gradient(#00C2FF 0% ${day.pct * 0.5}%, #1D63FF ${day.pct}%, ${active ? 'rgba(255,255,255,0.18)' : '#E2E8F0'} ${day.pct}% 100%)`
              : active
                ? 'conic-gradient(rgba(255,255,255,0.22) 0% 100%)'
                : 'conic-gradient(#E2E8F0 0% 100%)';

            return (
              <button
                key={day.date}
                onClick={() => handleDayPress(day.date)}
                className={`flex flex-col items-center gap-1 py-2 rounded-2xl transition-all duration-200 active:scale-95 ${
                  active
                    ? 'bg-obsidian text-white shadow-md scale-[1.04]'
                    : 'bg-white/75 text-slate-500 hover:bg-white'
                }`}
              >
                <span
                  className={`text-[9px] font-mono font-bold uppercase ${
                    active ? 'text-cobalt-ice' : 'text-slate-400'
                  }`}
                >
                  {weekday}
                </span>
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300"
                  style={{ background: ringBg }}
                >
                  <div
                    className={`w-[26px] h-[26px] rounded-full flex items-center justify-center text-[11px] font-mono font-bold ${
                      active ? 'bg-obsidian text-white' : 'bg-white text-obsidian'
                    }`}
                  >
                    {dayNum}
                  </div>
                </div>
                <span
                  className={`text-[8px] font-mono leading-none ${
                    active ? 'text-slate-300' : hasData ? 'text-cobalt font-bold' : 'text-slate-300'
                  }`}
                >
                  {hasData ? `${day.kcal}` : '—'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Expandable Selected Day Quick Snapshot */}
      {expandedDayDetail && (
        <div
          key={`detail-${date}`}
          className="ios-fade-up rounded-[20px] bg-white px-3.5 py-2.5 shadow-xs flex items-center justify-between gap-2"
        >
          {meals.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <i className="ph-duotone ph-calendar-blank text-cobalt text-base" />
              <span>No meals on {titleLabel}</span>
            </div>
          ) : (
            <div className="min-w-0">
              <div className="text-[11px] font-mono font-bold text-cobalt">
                {meals.length} {meals.length === 1 ? 'meal' : 'meals'} · {totals.kcal} kcal
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                {meals.map(m => `${m.time} ${m.name.split(',')[0]}`).join(' · ')}
              </div>
            </div>
          )}
          <button
            onClick={() => setExpandedDayDetail(false)}
            className="text-[10px] font-mono font-bold text-slate-400 hover:text-obsidian shrink-0 px-1"
          >
            HIDE
          </button>
        </div>
      )}

      {/* ZONE A: DARK OBSIDIAN HERO CALORIE & MACRO CARD */}
      <div key={`hero-${date}`} className="ios-fade-up hero-obsidian-card p-5 space-y-4 shadow-lg">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-cobalt-ice font-semibold">
              Remaining
            </span>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-4xl font-extrabold font-mono tracking-tight text-white">
                {remaining.kcal}
              </span>
              <span className="text-xs font-mono text-slate-400">/ {targets.kcal}</span>
            </div>
            <div className="mt-2 inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-mono text-slate-200">
              <span>
                In <strong className="text-white">{totals.kcal}</strong>
              </span>
              <span className="text-white/25">·</span>
              <span>
                Left <strong className="text-cobalt-ice">{remaining.kcal}</strong>
              </span>
            </div>
          </div>

          <div
            className="relative w-20 h-20 rounded-full flex items-center justify-center shrink-0 transition-all duration-500"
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

        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10">
          <div className="p-2.5 rounded-xl bg-white/[0.06] space-y-1.5">
            <div className="flex justify-between items-center text-[10px] font-mono">
              <span className="text-cobalt-ice font-bold">PROT</span>
              <span className="text-white font-semibold">{Math.round(totals.protein)}g</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-cobalt transition-all duration-500"
                style={{ width: `${pctP}%` }}
              />
            </div>
            <div className="text-[9px] font-mono text-slate-400 text-right">/{targets.protein}g</div>
          </div>

          <div className="p-2.5 rounded-xl bg-white/[0.06] space-y-1.5">
            <div className="flex justify-between items-center text-[10px] font-mono">
              <span className="text-blue-300 font-bold">CARB</span>
              <span className="text-white font-semibold">{Math.round(totals.carbs)}g</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-cobalt-ice transition-all duration-500"
                style={{ width: `${pctC}%` }}
              />
            </div>
            <div className="text-[9px] font-mono text-slate-400 text-right">/{targets.carbs}g</div>
          </div>

          <div className="p-2.5 rounded-xl bg-white/[0.06] space-y-1.5">
            <div className="flex justify-between items-center text-[10px] font-mono">
              <span className="text-slate-300 font-bold">FAT</span>
              <span className="text-white font-semibold">{Math.round(totals.fat)}g</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-white transition-all duration-500"
                style={{ width: `${pctF}%` }}
              />
            </div>
            <div className="text-[9px] font-mono text-slate-400 text-right">/{targets.fat}g</div>
          </div>
        </div>
      </div>

      {/* ZONE B: RECOMMENDED MEALS + ASK AI */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-500">
            Recommended
          </h3>
          <button
            onClick={() => onNavigate('ai-coach')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-obsidian text-white active:scale-95 transition-transform shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5 text-cobalt-ice" />
            <span className="text-[11px] font-bold">Ask AI</span>
          </button>
        </div>

        <div className="flex gap-2.5 overflow-x-auto pb-1 phone-scroll">
          {recommended.map(food => (
            <div
              key={food.id}
              className="segment-card p-3 min-w-[195px] max-w-[195px] shrink-0 flex flex-col justify-between gap-2.5 active:scale-[0.98] transition-transform"
            >
              <div className="flex items-start justify-between gap-2">
                <FoodBadge art={food.art} sizeClass="w-10 h-10" iconSize="text-xl" />
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-cobalt-tint text-cobalt uppercase">
                  {food.brand.split(' ')[0]}
                </span>
              </div>
              <div>
                <div className="text-xs font-bold text-obsidian line-clamp-1">{food.name}</div>
                <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                  {food.serving} · <strong className="text-cobalt">P {food.p}g</strong>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-xs font-mono font-extrabold text-obsidian">
                  {food.kcal} <span className="text-[10px] font-normal text-slate-400">kcal</span>
                </span>
                <button
                  onClick={() => onQuickLogFood(food)}
                  className="px-2.5 py-1 rounded-lg bg-cobalt text-white text-[11px] font-bold hover:bg-cobalt-deep active:scale-95 transition flex items-center gap-1"
                >
                  <Plus className="w-3 h-3 stroke-[2.5]" />
                  <span>Log</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ZONE C: LOGGED MEALS TIMELINE */}
      <div className="space-y-2 pt-0.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-500">
            Meals
          </h3>
          <span className="text-[11px] font-mono font-semibold text-cobalt">{meals.length}</span>
        </div>

        <div className="space-y-2.5">
          {meals.length === 0 ? (
            <div
              key={`empty-${date}`}
              className="ios-fade-up segment-card p-6 text-center space-y-3"
            >
              <div className="w-12 h-12 mx-auto rounded-2xl bg-frost flex items-center justify-center text-cobalt ios-soft-pulse">
                <i className="ph-duotone ph-bowl-food text-2xl" />
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-obsidian">No meals yet</p>
                <p className="text-[11px] text-slate-400">Tap below to start logging</p>
              </div>
              <button
                onClick={() => onNavigate('add-meal')}
                className="px-5 py-2 rounded-xl bg-cobalt text-white text-xs font-bold active:scale-95 transition-transform shadow-sm"
              >
                Add Meal
              </button>
            </div>
          ) : (
            meals.map(meal => (
              <div
                key={meal.id}
                className="ios-fade-up segment-card p-3 flex items-center justify-between gap-2.5"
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

                <div className="flex items-center gap-1.5 shrink-0 pl-2 border-l border-slate-100">
                  <div className="text-right">
                    <div className="text-base font-mono font-extrabold text-obsidian">
                      {meal.kcal}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 uppercase">kcal</div>
                  </div>
                  <button
                    onClick={() => onDeleteMeal(meal.id)}
                    title="Remove entry"
                    className="w-7 h-7 rounded-lg text-slate-300 hover:text-obsidian hover:bg-frost flex items-center justify-center active:scale-90 transition"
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
