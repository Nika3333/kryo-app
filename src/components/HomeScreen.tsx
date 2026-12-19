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
      icon: 'ph-fork-knife',
      iconWrap: 'bg-violet-50 text-violet-600',
      bar: 'bg-gradient-to-r from-violet-500 to-indigo-500',
      track: 'bg-violet-100/80',
      value: Math.round(totals.protein),
      target: targets.protein,
      pct: pctP
    },
    {
      label: 'Carbs',
      icon: 'ph-grains',
      iconWrap: 'bg-amber-50 text-amber-500',
      bar: 'bg-gradient-to-r from-amber-400 to-orange-400',
      track: 'bg-amber-100/80',
      value: Math.round(totals.carbs),
      target: targets.carbs,
      pct: pctC
    },
    {
      label: 'Fat',
      icon: 'ph-avocado',
      iconWrap: 'bg-emerald-50 text-emerald-500',
      bar: 'bg-gradient-to-r from-emerald-400 to-teal-500',
      track: 'bg-emerald-100/80',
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

      {/* 7-Day Mini Progress Ring Strip */}
      {weekDays.length > 0 && (
        <div className="grid grid-cols-7 gap-1.5">
          {weekDays.map(day => {
            const dObj = new Date(`${day.date}T12:00:00`);
            const weekday = dObj.toLocaleDateString('en-US', { weekday: 'narrow' });
            const dayNum = dObj.getDate();
            const active = day.date === date;
            const hasData = day.mealCount > 0 && day.kcal > 0;
            const ringBg = hasData
              ? `conic-gradient(#38BDF8 0% ${day.pct * 0.45}%, #2563EB ${day.pct}%, ${active ? 'rgba(255,255,255,0.22)' : '#E5E7EB'} ${day.pct}% 100%)`
              : active
                ? 'conic-gradient(rgba(255,255,255,0.28) 0% 100%)'
                : 'conic-gradient(#E5E7EB 0% 100%)';

            return (
              <button
                key={day.date}
                onClick={() => handleDayPress(day.date)}
                className={`flex flex-col items-center gap-1 py-2 rounded-2xl transition-all duration-200 active:scale-95 ${
                  active
                    ? 'bg-obsidian text-white shadow-md scale-[1.03]'
                    : 'bg-white/85 text-slate-500 hover:bg-white'
                }`}
              >
                <span
                  className={`text-[9px] font-bold uppercase ${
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
                    className={`w-[26px] h-[26px] rounded-full flex items-center justify-center text-[11px] font-bold tabular-nums ${
                      active ? 'bg-obsidian text-white' : 'bg-white text-obsidian'
                    }`}
                  >
                    {dayNum}
                  </div>
                </div>
                <span
                  className={`text-[8px] tabular-nums leading-none ${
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

      {/* Vibrant Fire Calorie Hero Card (Kalorio-inspired) */}
      <div key={`hero-${date}`} className="ios-fade-up hero-calorie-card p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5">
              <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
                <i className="ph-duotone ph-fire text-white text-sm" />
              </div>
              <span className="text-xs font-semibold text-white/90">Daily Calories</span>
            </div>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-[42px] font-extrabold tracking-tight text-white tabular-nums leading-none">
                {remaining.kcal}
              </span>
              <span className="text-sm font-semibold text-white/80">left</span>
            </div>
            <div className="text-xs font-medium text-white/80 mt-2 tabular-nums">
              {totals.kcal} / {targets.kcal} kcal
            </div>
          </div>

          <div
            className="relative w-20 h-20 rounded-full flex items-center justify-center shrink-0 transition-all duration-500"
            style={{
              background: `conic-gradient(#FFFFFF ${pctKcal}%, rgba(255,255,255,0.26) ${pctKcal}% 100%)`
            }}
          >
            <div className="w-[66px] h-[66px] rounded-full bg-[#F97316] flex flex-col items-center justify-center">
              <span className="text-base font-extrabold text-white tabular-nums leading-none">
                {pctKcal}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Macros Today Card — Full Names, Illustrations & Inline 0g / 185g */}
      <div className="ios-fade-up segment-card p-4 space-y-3.5">
        <h3 className="text-sm font-extrabold text-obsidian">Macros Today</h3>
        <div className="space-y-3">
          {macroRows.map(m => (
            <div key={m.label} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${m.iconWrap}`}
                  >
                    <i className={`ph-duotone ${m.icon} text-lg`} />
                  </div>
                  <span className="text-[13px] font-bold text-obsidian">{m.label}</span>
                </div>
                <span className="text-[13px] font-bold text-obsidian tabular-nums whitespace-nowrap">
                  {m.value}g{' '}
                  <span className="font-medium text-slate-400">/ {m.target}g</span>
                </span>
              </div>
              <div className={`h-2.5 rounded-full overflow-hidden ${m.track}`}>
                <div
                  className={`h-full rounded-full transition-all duration-500 ${m.bar}`}
                  style={{ width: `${Math.max(m.pct, m.value > 0 ? 4 : 0)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Compact, Simple Recommended Meals */}
      <div className="space-y-2">
        <h3 className="text-sm font-extrabold text-obsidian px-1">Recommended</h3>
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
                  <span className="font-bold text-obsidian">{food.kcal} kcal</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-600 font-semibold text-[10px] leading-none">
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
      </div>

      {/* Meals Section (no lonely "0" on the right side) */}
      <div className="space-y-2 pt-0.5">
        <h3 className="text-sm font-extrabold text-obsidian px-1">Meals</h3>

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
                    <span className="px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-600 font-semibold text-[10px] leading-none">
                      {meal.p}g P
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-600 font-semibold text-[10px] leading-none">
                      {meal.c}g C
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-600 font-semibold text-[10px] leading-none">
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
    </div>
  );
}
