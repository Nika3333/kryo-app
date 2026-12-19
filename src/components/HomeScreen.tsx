import { Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { kryoApi } from '../api/client';
import type { DailyLogsResponse, FoodItem, MealLog, ScreenId, WeeklyDaySummary } from '../types';
import { APP_VERSION } from '../version';
import { FoodBadge } from './FoodBadge';

interface HomeScreenProps {
  daily: DailyLogsResponse;
  weekDays: WeeklyDaySummary[];
  onNavigate: (screen: ScreenId) => void;
  onQuickLogFood: (food: FoodItem) => void;
  onUpdateMeal: (
    id: string,
    payload: { name: string; grams: number; kcal: number; p: number; c: number; f: number },
    date?: string
  ) => Promise<void>;
  onDeleteMeal: (id: string) => void;
  onSelectDate: (date: string) => void;
}

function compactKcal(val: number): string {
  if (!val || val <= 0) return '0';
  if (val >= 1000) return `${(val / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.round(val));
}

export function HomeScreen({
  daily,
  weekDays,
  onNavigate,
  onQuickLogFood,
  onUpdateMeal,
  onDeleteMeal,
  onSelectDate: _onSelectDate
}: HomeScreenProps) {
  const { targets, totals, remaining, meals, recommended, date } = daily;
  const [bubbleDay, setBubbleDay] = useState<DailyLogsResponse | null>(null);
  const [loadingBubble, setLoadingBubble] = useState(false);
  const [editingMeal, setEditingMeal] = useState<MealLog | null>(null);
  const [editingDate, setEditingDate] = useState<string>(date);
  const [editDraft, setEditDraft] = useState({
    name: '',
    grams: '',
    kcal: '',
    p: '',
    c: '',
    f: ''
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);
  const isToday = date === todayStr;

  const pctKcal = Math.min(100, Math.round((totals.kcal / Math.max(1, targets.kcal)) * 100));
  const pctP = Math.min(100, Math.round((totals.protein / Math.max(1, targets.protein)) * 100));
  const pctC = Math.min(100, Math.round((totals.carbs / Math.max(1, targets.carbs)) * 100));
  const pctF = Math.min(100, Math.round((totals.fat / Math.max(1, targets.fat)) * 100));

  const formatDateLabel = (d: string) =>
    d === todayStr
      ? 'Today'
      : new Date(`${d}T12:00:00`).toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric'
        });

  const titleLabel = formatDateLabel(date);

  const handleDayPress = async (dayDate: string) => {
    if (dayDate === date) {
      setBubbleDay(daily);
      return;
    }
    setLoadingBubble(true);
    setBubbleDay({
      ...daily,
      date: dayDate,
      meals: [],
      totals: { kcal: 0, protein: 0, carbs: 0, fat: 0 }
    });
    try {
      const res = await kryoApi.getDailyLogs(dayDate);
      setBubbleDay(res);
    } catch {
      // Keep empty preview if request fails
    } finally {
      setLoadingBubble(false);
    }
  };

  const startEditMeal = (meal: MealLog, targetDate: string = date) => {
    setEditingMeal(meal);
    setEditingDate(targetDate);
    setEditDraft({
      name: meal.name,
      grams: String(meal.grams),
      kcal: String(meal.kcal),
      p: String(meal.p),
      c: String(meal.c),
      f: String(meal.f)
    });
  };

  const saveEditMeal = async () => {
    if (!editingMeal) return;
    setSavingEdit(true);
    try {
      const payload = {
        name: editDraft.name.trim() || editingMeal.name,
        grams: Number(editDraft.grams) || editingMeal.grams,
        kcal: Number(editDraft.kcal) || 0,
        p: Number(editDraft.p) || 0,
        c: Number(editDraft.c) || 0,
        f: Number(editDraft.f) || 0
      };
      if (editingDate === date) {
        await onUpdateMeal(editingMeal.id, payload, editingDate);
        if (bubbleDay && bubbleDay.date === editingDate) {
          const fresh = await kryoApi.getDailyLogs(editingDate);
          setBubbleDay(fresh);
        }
      } else {
        const fresh = await kryoApi.updateMeal(editingMeal.id, payload, editingDate);
        setBubbleDay(fresh);
      }
      setEditingMeal(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleBubbleDelete = async (mealId: string) => {
    if (!bubbleDay) return;
    if (bubbleDay.date === date) {
      onDeleteMeal(mealId);
      setBubbleDay(prev =>
        prev
          ? { ...prev, meals: prev.meals.filter(m => m.id !== mealId) }
          : null
      );
      return;
    }
    try {
      const fresh = await kryoApi.deleteMeal(mealId, bubbleDay.date);
      setBubbleDay(fresh);
    } catch {
      // Ignore delete error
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
      {/* Clean Minimal Top Header */}
      <div className="flex items-center justify-between pt-0.5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-cobalt to-cobalt-ice flex items-center justify-center text-white shadow-sm">
            <i className="ph-duotone ph-snowflake text-xl" />
          </div>
          <div className="flex items-baseline gap-2">
            <h2 className="text-[24px] font-extrabold tracking-tight text-obsidian leading-none">
              {titleLabel}
            </h2>
            <span className="px-1.5 py-0.5 rounded-full bg-white border border-slate-900/5 text-[9px] font-bold text-slate-400 tabular-nums shadow-xs">
              v{APP_VERSION}
            </span>
          </div>
        </div>

        <button
          onClick={() => onNavigate('ai-coach')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-900/8 text-obsidian active:scale-95 transition-transform shadow-xs"
        >
          <Sparkles className="w-3.5 h-3.5 text-cobalt" />
          <span className="text-[11px] font-bold">Ask AI</span>
        </button>
      </div>

      {/* Compact Kalorio-Style 7-Day Ring Strip with daily calorie count */}
      {weekDays.length > 0 && (
        <div className="grid grid-cols-7 gap-1 px-0.5">
          {weekDays.map(day => {
            const dObj = new Date(`${day.date}T12:00:00`);
            const weekday = dObj.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2);
            const dayNum = dObj.getDate();
            const active = day.date === date;
            const hasData = day.mealCount > 0 && day.kcal > 0;
            const pct = hasData ? Math.min(100, Math.max(4, day.pct)) : 0;
            // Never show a full blue circle when 0 kcal is logged!
            const ringBg = hasData
              ? `conic-gradient(#2563EB ${pct}%, #E5E7EB ${pct}% 100%)`
              : '#E5E7EB';

            return (
              <button
                key={day.date}
                onClick={() => handleDayPress(day.date)}
                className="flex flex-col items-center gap-0.5 py-1 rounded-2xl transition-all duration-200 active:scale-95"
              >
                <span
                  className={`text-[10px] font-semibold leading-none ${
                    active ? 'text-cobalt font-bold' : 'text-slate-400'
                  }`}
                >
                  {weekday}
                </span>
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 mt-0.5 ${
                    active ? 'scale-105 ring-2 ring-cobalt/30' : ''
                  }`}
                  style={{ background: ringBg }}
                >
                  <div
                    className={`w-[30px] h-[30px] rounded-full flex items-center justify-center text-xs font-bold tabular-nums ${
                      active
                        ? 'bg-white text-cobalt'
                        : hasData
                          ? 'bg-white text-obsidian'
                          : 'bg-frost text-slate-400'
                    }`}
                  >
                    {dayNum}
                  </div>
                </div>
                <span
                  className={`text-[9px] font-bold tabular-nums leading-none mt-0.5 ${
                    hasData ? (active ? 'text-cobalt' : 'text-slate-500') : 'text-slate-300'
                  }`}
                >
                  {compactKcal(day.kcal)}
                </span>
              </button>
            );
          })}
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

      {/* Compact Macros Today Card */}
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

      {/* Meals Section */}
      <div className="space-y-2 pt-0.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-extrabold text-obsidian">Meals</h3>
          <button
            onClick={() => onNavigate('add-meal')}
            className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-cobalt/10 border border-cobalt/25 text-cobalt backdrop-blur-md text-[11px] font-bold active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.6]" />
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
                  <div className="text-right mr-0.5">
                    <div className="text-sm font-extrabold text-obsidian tabular-nums">
                      {meal.kcal}
                    </div>
                    <div className="text-[10px] font-medium text-slate-400">kcal</div>
                  </div>
                  <button
                    onClick={() => startEditMeal(meal)}
                    title="Edit meal"
                    className="w-7 h-7 rounded-lg bg-frost text-slate-500 flex items-center justify-center active:scale-90 transition"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onDeleteMeal(meal.id)}
                    title="Remove entry"
                    className="w-7 h-7 rounded-lg bg-rose-50 text-rose-500 flex items-center justify-center active:scale-90 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Compact Recommended Meals */}
      <div className="space-y-2 pt-0.5">
        <h3 className="text-sm font-extrabold text-obsidian px-1">Recommended</h3>
        {recommended.length === 0 ? (
          <div className="segment-card p-4 text-center text-xs text-slate-400">
            You’ve logged today’s recommended meals.
          </div>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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

      {/* Selected Day Nutrition & Meals Bubble Modal (does NOT change Home date) */}
      {bubbleDay && (() => {
        const bPct = Math.min(
          100,
          Math.round((bubbleDay.totals.kcal / Math.max(1, bubbleDay.targets.kcal)) * 100)
        );
        const bLeft = Math.max(0, bubbleDay.targets.kcal - bubbleDay.totals.kcal);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-obsidian/30 backdrop-blur-md"
            onClick={() => setBubbleDay(null)}
          >
            <div
              onClick={e => e.stopPropagation()}
              className="ios-fade-up w-full max-w-[380px] max-h-[80dvh] rounded-[30px] bg-white/95 backdrop-blur-xl shadow-2xl border border-white flex flex-col overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-base font-extrabold text-obsidian">
                  {formatDateLabel(bubbleDay.date)}
                </h3>
                <button
                  onClick={() => setBubbleDay(null)}
                  className="w-8 h-8 rounded-full bg-frost text-slate-500 flex items-center justify-center active:scale-95 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {/* Simpler Blue Calorie Card matching Home */}
                <div className="hero-obsidian-card px-4 py-3.5 rounded-[22px] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-semibold text-white/75">Calories</div>
                    <div className="flex items-baseline gap-1.5 mt-0.5 tabular-nums">
                      <span className="text-[28px] font-extrabold tracking-tight text-white leading-none">
                        {bLeft}
                      </span>
                      <span className="text-xs font-semibold text-white/75">left</span>
                    </div>
                    <div className="text-[11px] font-medium text-white/75 mt-1 tabular-nums">
                      {bubbleDay.totals.kcal} / {bubbleDay.targets.kcal} kcal
                    </div>
                  </div>
                  <div
                    className="w-14 h-14 rounded-full flex items-center justify-center shrink-0"
                    style={{
                      background: `conic-gradient(#FFFFFF ${bPct}%, rgba(255,255,255,0.24) ${bPct}% 100%)`
                    }}
                  >
                    <div className="w-[44px] h-[44px] rounded-full bg-cobalt flex items-center justify-center">
                      <span className="text-[11px] font-extrabold text-white tabular-nums leading-none">
                        {bPct}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Macro Pills with crisp outlines */}
                <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                  <div className="p-2.5 rounded-2xl bg-emerald-50 border border-emerald-200/80">
                    <div className="text-[10px] font-semibold text-emerald-600/85">Protein</div>
                    <div className="text-sm font-extrabold text-emerald-700">
                      {Math.round(bubbleDay.totals.protein)}g
                    </div>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-yellow-50 border border-yellow-200/90">
                    <div className="text-[10px] font-semibold text-yellow-600/85">Carbs</div>
                    <div className="text-sm font-extrabold text-yellow-700">
                      {Math.round(bubbleDay.totals.carbs)}g
                    </div>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-orange-50 border border-orange-200/80">
                    <div className="text-[10px] font-semibold text-orange-600/85">Fat</div>
                    <div className="text-sm font-extrabold text-orange-700">
                      {Math.round(bubbleDay.totals.fat)}g
                    </div>
                  </div>
                </div>

                {/* Meals section (smaller & separated when empty) */}
                <div className="pt-2.5 border-t border-slate-100">
                  {loadingBubble ? (
                    <div className="py-2.5 text-center text-[11px] font-medium text-slate-400">
                      Loading meals...
                    </div>
                  ) : bubbleDay.meals.length === 0 ? (
                    <div className="py-2 text-center text-[11px] font-medium text-slate-400">
                      No meals logged on {formatDateLabel(bubbleDay.date)}.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {bubbleDay.meals.map(meal => (
                        <div
                          key={meal.id}
                          className="p-2.5 rounded-2xl bg-frost flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-obsidian truncate">{meal.name}</div>
                            <div className="text-[10px] text-slate-400 tabular-nums mt-0.5">
                              {meal.grams}g · {meal.kcal} kcal · P{meal.p} C{meal.c} F{meal.f}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => startEditMeal(meal, bubbleDay.date)}
                              className="w-7 h-7 rounded-lg bg-white text-slate-600 flex items-center justify-center shadow-xs"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleBubbleDelete(meal.id)}
                              className="w-7 h-7 rounded-lg bg-rose-50 text-rose-500 flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Edit Logged Meal Modal */}
      {editingMeal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-obsidian/45 backdrop-blur-sm"
          onClick={() => setEditingMeal(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="ios-fade-up w-full max-w-[360px] rounded-[28px] bg-white p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-obsidian">Edit Meal</h3>
              <button
                onClick={() => setEditingMeal(null)}
                className="w-8 h-8 rounded-full bg-frost text-slate-500 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-400 px-1">Name</span>
                <input
                  type="text"
                  value={editDraft.name}
                  onChange={e => setEditDraft({ ...editDraft, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-frost font-semibold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                />
              </label>
              <div className="grid grid-cols-2 gap-2 tabular-nums">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-400 px-1">Grams</span>
                  <input
                    type="number"
                    value={editDraft.grams}
                    onChange={e => setEditDraft({ ...editDraft, grams: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-2xl bg-frost font-bold text-obsidian focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-orange-600 px-1">Calories</span>
                  <input
                    type="number"
                    value={editDraft.kcal}
                    onChange={e => setEditDraft({ ...editDraft, kcal: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-2xl bg-orange-50 font-bold text-orange-700 focus:outline-none"
                  />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2 tabular-nums">
                <label className="block space-y-1">
                  <span className="text-[10px] font-bold text-emerald-600 px-1">Protein (g)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={editDraft.p}
                    onChange={e => setEditDraft({ ...editDraft, p: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-2xl bg-emerald-50 font-bold text-emerald-700 focus:outline-none text-center"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] font-bold text-yellow-600 px-1">Carbs (g)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={editDraft.c}
                    onChange={e => setEditDraft({ ...editDraft, c: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-2xl bg-yellow-50 font-bold text-yellow-700 focus:outline-none text-center"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] font-bold text-orange-600 px-1">Fat (g)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={editDraft.f}
                    onChange={e => setEditDraft({ ...editDraft, f: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-2xl bg-orange-50 font-bold text-orange-700 focus:outline-none text-center"
                  />
                </label>
              </div>
            </div>

            <button
              disabled={savingEdit}
              onClick={saveEditMeal}
              className="w-full py-3 rounded-full bg-cobalt text-white text-xs font-extrabold active:scale-95 transition disabled:opacity-60"
            >
              {savingEdit ? 'Saving...' : 'Save Meal'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
