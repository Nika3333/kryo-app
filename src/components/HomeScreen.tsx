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

  const macroRows = [
    {
      label: 'Protein',
      icon: 'ph-barbell',
      iconWrap: 'bg-emerald-50 text-emerald-600',
      bar: 'bg-gradient-to-r from-emerald-400 to-teal-500',
      track: 'bg-emerald-100/80',
      value: Math.round(totals.protein),
      target: targets.protein,
      pct: pctP
    },
    {
      label: 'Carbs',
      icon: 'ph-grains',
      iconWrap: 'bg-yellow-50 text-yellow-600',
      bar: 'bg-gradient-to-r from-yellow-300 to-amber-400',
      track: 'bg-yellow-100/80',
      value: Math.round(totals.carbs),
      target: targets.carbs,
      pct: pctC
    },
    {
      label: 'Fat',
      icon: 'ph-avocado',
      iconWrap: 'bg-orange-50 text-orange-500',
      bar: 'bg-gradient-to-r from-orange-400 to-orange-500',
      track: 'bg-orange-100/80',
      value: Math.round(totals.fat),
      target: targets.fat,
      pct: pctF
    }
  ];

  return (
    <div className="p-4 pb-6 space-y-4 bg-frost min-h-full">
      {/* Clean Minimal Top Header (no TDEE pill) */}
      <div className="flex items-center justify-between pt-0.5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-cobalt to-cobalt-ice flex items-center justify-center text-white shadow-sm">
            <i className="ph-duotone ph-snowflake text-xl" />
          </div>
          <div className="flex items-baseline gap-2">
            <h2 className="text-[24px] font-extrabold tracking-tight text-obsidian leading-none">
              {titleLabel}
            </h2>
            <span className="px-1.5 py-0.5 rounded-full bg-white text-[9px] font-bold text-slate-400 tabular-nums shadow-xs">
              v{APP_VERSION}
            </span>
          </div>
        </div>

        <button
          onClick={() => onNavigate('ai-coach')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white text-obsidian active:scale-95 transition-transform shadow-xs"
        >
          <Sparkles className="w-3.5 h-3.5 text-cobalt" />
          <span className="text-[11px] font-bold">Ask AI</span>
        </button>
      </div>

      {/* Compact Kalorio-Style 7-Day Ring Strip */}
      {weekDays.length > 0 && (
        <div className="grid grid-cols-7 gap-1 px-0.5">
          {weekDays.map(day => {
            const dObj = new Date(`${day.date}T12:00:00`);
            const weekday = dObj.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2);
            const dayNum = dObj.getDate();
            const active = day.date === date;
            const hasData = day.mealCount > 0 && day.kcal > 0;
            const ringBg = hasData
              ? `conic-gradient(#2563EB ${day.pct}%, #E5E7EB ${day.pct}% 100%)`
              : active
                ? 'conic-gradient(#2563EB 0% 100%)'
                : 'conic-gradient(#E5E7EB 0% 100%)';

            return (
              <button
                key={day.date}
                onClick={() => handleDayPress(day.date)}
                className="flex flex-col items-center gap-1 py-1 rounded-2xl transition-all duration-200 active:scale-95"
              >
                <span
                  className={`text-[10px] font-semibold leading-none ${
                    active ? 'text-cobalt font-bold' : 'text-slate-400'
                  }`}
                >
                  {weekday}
                </span>
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 ${
                    active ? 'scale-110 shadow-[0_4px_12px_-4px_rgba(37,99,235,0.45)]' : ''
                  }`}
                  style={{ background: ringBg }}
                >
                  <div
                    className={`w-[30px] h-[30px] rounded-full flex items-center justify-center text-xs font-bold tabular-nums ${
                      active ? 'bg-white text-cobalt' : hasData ? 'bg-white text-obsidian' : 'bg-frost text-slate-400'
                    }`}
                  >
                    {dayNum}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Expandable Selected Day Snapshot */}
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
              <div className="text-[11px] font-bold text-cobalt tabular-nums">
                {meals.length} {meals.length === 1 ? 'meal' : 'meals'} · {totals.kcal} kcal
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                {meals.map(m => `${m.time} ${m.name.split(',')[0]}`).join(' · ')}
              </div>
            </div>
          )}
          <button
            onClick={() => setExpandedDayDetail(false)}
            className="text-[10px] font-bold text-slate-400 hover:text-obsidian shrink-0 px-1"
          >
            Hide
          </button>
        </div>
      )}

      {/* Vibrant Blue Hero Calorie Card */}
      <div key={`hero-${date}`} className="ios-fade-up hero-obsidian-card p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold text-white/80">Daily Calories</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-[42px] font-extrabold tracking-tight text-white tabular-nums leading-none">
                {remaining.kcal}
              </span>
              <span className="text-sm font-semibold text-white/75">left</span>
            </div>
            <div className="text-xs font-medium text-white/75 mt-2 tabular-nums">
              {totals.kcal} / {targets.kcal} kcal
            </div>
          </div>

          <div
            className="relative w-20 h-20 rounded-full flex items-center justify-center shrink-0 transition-all duration-500"
            style={{
              background: `conic-gradient(#FFFFFF ${pctKcal}%, rgba(255,255,255,0.24) ${pctKcal}% 100%)`
            }}
          >
            <div className="w-[66px] h-[66px] rounded-full bg-cobalt flex flex-col items-center justify-center">
              <span className="text-base font-extrabold text-white tabular-nums leading-none">
                {pctKcal}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Compact Macros Today Card — Full Names, Illustrations & Inline 0g / 185g */}
      <div className="ios-fade-up segment-card px-3.5 py-3 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold text-obsidian">Macros Today</h3>
        </div>
        <div className="space-y-2">
          {macroRows.map(m => (
            <div key={m.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${m.iconWrap}`}
                  >
                    <i className={`ph-duotone ${m.icon} text-sm`} />
                  </div>
                  <span className="text-xs font-bold text-obsidian">{m.label}</span>
                </div>
                <span className="text-xs font-bold text-obsidian tabular-nums whitespace-nowrap">
                  {m.value}g{' '}
                  <span className="font-medium text-slate-400">/ {m.target}g</span>
                </span>
              </div>
              <div className={`h-1.5 rounded-full overflow-hidden ${m.track}`}>
                <div
                  className={`h-full rounded-full transition-all duration-500 ${m.bar}`}
                  style={{ width: `${Math.max(m.pct, m.value > 0 ? 4 : 0)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Meals Section (placed right below Macros with always-available + Add button) */}
      <div className="space-y-2 pt-0.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-extrabold text-obsidian">Meals</h3>
          <button
            onClick={() => onNavigate('add-meal')}
            className="flex items-center gap-1 px-3 py-1 rounded-full bg-cobalt-soft text-cobalt text-[11px] font-bold hover:bg-cobalt-tint active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Add</span>
          </button>
        </div>

        <div className="space-y-2.5">
          {meals.length === 0 ? (
            <div
              key={`empty-${date}`}
              className="ios-fade-up segment-card p-6 text-center space-y-3"
            >
              <div className="w-12 h-12 mx-auto rounded-2xl bg-cobalt-soft flex items-center justify-center text-cobalt ios-soft-pulse">
                <i className="ph-duotone ph-bowl-food text-2xl" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-obsidian">No meals yet</p>
                <p className="text-xs text-slate-400">Tap below to add your first meal</p>
              </div>
              <button
                onClick={() => onNavigate('add-meal')}
                className="px-5 py-2.5 rounded-full bg-cobalt text-white text-xs font-bold active:scale-95 transition-transform shadow-sm"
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
                <FoodBadge art={meal.art} sizeClass="w-11 h-11" iconSize="text-xl" />

                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-bold text-obsidian truncate">{meal.name}</div>
                  <div className="flex items-center gap-1.5 text-[11px] font-medium mt-1 tabular-nums flex-wrap">
                    <span className="text-slate-400">{meal.time}</span>
                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-600 font-semibold text-[10px] leading-none">
                      {meal.p}g P
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-yellow-50 text-yellow-600 font-semibold text-[10px] leading-none">
                      {meal.c}g C
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-600 font-semibold text-[10px] leading-none">
                      {meal.f}g F
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <div className="text-right">
                    <div className="text-sm font-extrabold text-obsidian tabular-nums">
                      {meal.kcal}
                    </div>
                    <div className="text-[10px] font-medium text-slate-400">kcal</div>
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

      {/* Compact, Simple Recommended Meals (hides items already eaten today) */}
      <div className="space-y-2 pt-0.5">
        <h3 className="text-sm font-extrabold text-obsidian px-1">Recommended</h3>
        {recommended.length === 0 ? (
          <div className="segment-card p-4 text-center text-xs text-slate-400">
            You’ve logged today’s recommended meals.
          </div>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto pb-1 phone-scroll">
            {recommended.map(food => (
              <div
                key={food.id}
                className="segment-card px-3 py-3 min-w-[228px] shrink-0 flex items-center gap-3 active:scale-[0.98] transition-transform"
              >
                <FoodBadge art={food.art} sizeClass="w-10 h-10" iconSize="text-xl" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-[13px] font-bold text-obsidian truncate leading-tight">
                    {food.name.split(',')[0]}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] tabular-nums">
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-orange-50 to-rose-50 text-orange-600 font-bold text-[10px] leading-none">
                      <i className="ph-duotone ph-fire text-[11px] text-rose-500" />
                      {food.kcal} kcal
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-600 font-semibold text-[10px] leading-none">
                      {food.p}g protein
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => onQuickLogFood(food)}
                  aria-label={`Log ${food.name}`}
                  className="w-8 h-8 rounded-full bg-cobalt text-white flex items-center justify-center shrink-0 hover:bg-cobalt-deep active:scale-90 transition shadow-xs"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
