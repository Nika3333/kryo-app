import { Heart, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { kryoApi } from '../api/client';
import type { DailyLogsResponse, FoodItem, MealLog, ScreenId, WeeklyDaySummary } from '../types';
import { APP_VERSION } from '../version';
import { FoodBadge } from './FoodBadge';

const SAVED_FOODS_KEY = 'nutricio_saved_foods_v1';

function readSavedFoods(): FoodItem[] {
  try {
    const raw = localStorage.getItem(SAVED_FOODS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSavedFoods(items: FoodItem[]) {
  try {
    localStorage.setItem(SAVED_FOODS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

interface RealRecipe {
  id: string;
  name: string;
  category: string;
  area: string;
  imageUrl: string;
  ingredients: string[];
  instructions: string;
  kcal: number;
  p: number;
  c: number;
  f: number;
  servingGrams: number;
}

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
  onOpenAddForDate?: (date: string) => void;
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
  onSelectDate: _onSelectDate,
  onOpenAddForDate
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
  const [savedFoods, setSavedFoods] = useState<FoodItem[]>(() => readSavedFoods());
  const [recipes, setRecipes] = useState<RealRecipe[]>([]);

  const isMealSaved = (mealName: string) =>
    savedFoods.some(f => f.name.trim().toLowerCase() === mealName.trim().toLowerCase());

  const toggleSaveRecipe = (recipe: RealRecipe) => {
    setSavedFoods(prev => {
      const key = recipe.name.trim().toLowerCase();
      const exists = prev.some(f => f.name.trim().toLowerCase() === key);
      const next = exists
        ? prev.filter(f => f.name.trim().toLowerCase() !== key)
        : [
            {
              id: `saved_${recipe.id}`,
              name: recipe.name,
              art: 'ph-bowl-food',
              brand: 'Chef Recipe',
              category: 'Custom',
              serving: `${recipe.servingGrams}g`,
              servingGrams: recipe.servingGrams,
              kcal: recipe.kcal,
              p: recipe.p,
              c: recipe.c,
              f: recipe.f,
              fiber: 3,
              potassium: 0,
              iron: 0,
              verified: false,
              upc: null,
              nutriGrade: 'A',
              sugar: 0,
              sodium: 0
            },
            ...prev
          ].slice(0, 60);
      writeSavedFoods(next);
      return next;
    });
  };

  const getAiPrepNote = (food: FoodItem): string => {
    const n = food.name.toLowerCase();
    if (/chicken|turkey|beef|steak|mtsvadi/.test(n)) {
      return 'Season lightly with salt, pepper & garlic. Sear or grill 5–7 min per side until cooked through and pair with greens or rice.';
    }
    if (/salmon|tuna|fish/.test(n)) {
      return 'Brush with olive oil and lemon, then bake at 200°C for 12–14 min until flaky. Serve with steamed broccoli or rice.';
    }
    if (/yogurt|skyr|matsoni|oat/.test(n)) {
      return 'Spoon into a bowl, top with fresh berries or a drizzle of honey, and serve chilled for a quick high-protein meal.';
    }
    if (/egg|omelet/.test(n)) {
      return 'Cook in a lightly oiled non-stick pan for 3–4 min. Serve over toasted bread or alongside avocado slices.';
    }
    if (/salad|pkhali|broccoli/.test(n)) {
      return 'Toss crisp veggies with olive oil, lemon juice, and a pinch of salt right before serving.';
    }
    return `Measure ${food.serving} for ${food.kcal} kcal (${food.p}g protein). Combine with a lean protein or fresh veggies to hit your daily targets.`;
  };

  const toggleSaveMeal = (meal: MealLog) => {
    setSavedFoods(prev => {
      const key = meal.name.trim().toLowerCase();
      const exists = prev.some(f => f.name.trim().toLowerCase() === key);
      const next = exists
        ? prev.filter(f => f.name.trim().toLowerCase() !== key)
        : [
            {
              id: `saved_${meal.id}`,
              name: meal.name,
              art: meal.art || 'ph-fork-knife',
              brand: meal.source === 'AI QUICK' ? 'Saved Meal' : meal.source,
              category: 'Custom',
              serving: `${Math.round(meal.grams)}g`,
              servingGrams: Math.round(meal.grams) || 100,
              kcal: Math.round(meal.kcal),
              p: Number(meal.p),
              c: Number(meal.c),
              f: Number(meal.f),
              fiber: 0,
              potassium: 0,
              iron: 0,
              verified: false,
              upc: null,
              nutriGrade: 'B',
              sugar: 0,
              sodium: 0
            },
            ...prev
          ].slice(0, 60);
      writeSavedFoods(next);
      return next;
    });
  };
  const [activeRecipe, setActiveRecipe] = useState<RealRecipe | null>(null);
  const [activeFood, setActiveFood] = useState<FoodItem | null>(null);
  const [showRecipesPage, setShowRecipesPage] = useState(false);
  const [recipesFilter, setRecipesFilter] = useState<'all' | 'human' | 'ai'>('all');

  useEffect(() => {
    kryoApi
      .getRecommendedRecipes()
      .then(res => setRecipes(res.items || []))
      .catch(() => {});
  }, []);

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
    if (loadingBubble) return;
    setLoadingBubble(true);
    try {
      const res = await kryoApi.getDailyLogs(dayDate);
      setBubbleDay(res);
    } catch {
      // Do not flash empty modal on network error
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

  const handleEditGramsChange = (nextRaw: string) => {
    if (!editingMeal) return;
    const baseGrams = Number(editingMeal.grams);
    const nextGrams = Number(nextRaw);
    if (
      nextRaw.trim() === '' ||
      !Number.isFinite(nextGrams) ||
      nextGrams < 0 ||
      !Number.isFinite(baseGrams) ||
      baseGrams <= 0
    ) {
      setEditDraft(prev => ({ ...prev, grams: nextRaw }));
      return;
    }
    const factor = nextGrams / baseGrams;
    const round1 = (n: number) => String(Math.round(n * 10) / 10);
    setEditDraft(prev => ({
      ...prev,
      grams: nextRaw,
      kcal: String(Math.round(editingMeal.kcal * factor)),
      p: round1(editingMeal.p * factor),
      c: round1(editingMeal.c * factor),
      f: round1(editingMeal.f * factor)
    }));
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
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-green-600 via-green-500 to-lime-400 flex items-center justify-center text-white shadow-sm">
            <i className="ph-duotone ph-plant text-xl" />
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
          className="liquid-glass-btn flex items-center gap-1.5 px-3 py-1.5 rounded-full active:scale-95 transition-transform"
        >
          <Sparkles className="w-3.5 h-3.5" />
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

      {/* Vibrant Blue Hero Calorie Card (turns crimson if over daily limit) */}
      {(() => {
        const isOver = totals.kcal > targets.kcal;
        const overBy = Math.round(totals.kcal - targets.kcal);
        return (
          <div
            key={`hero-${date}`}
            className={`ios-fade-up p-5 ${isOver ? 'hero-over-card' : 'hero-obsidian-card'}`}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="text-xs font-semibold text-white/80">
                  {isOver ? 'Over Calorie Limit' : 'Daily Calories'}
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-[42px] font-extrabold tracking-tight text-white tabular-nums leading-none">
                    {isOver ? overBy : remaining.kcal}
                  </span>
                  <span className="text-sm font-semibold text-white/80">
                    {isOver ? 'over' : 'left'}
                  </span>
                </div>
                <div className="text-xs font-medium text-white/80 mt-2 tabular-nums">
                  {totals.kcal} / {targets.kcal} kcal
                </div>
              </div>

              <div
                className="relative w-20 h-20 rounded-full flex items-center justify-center shrink-0 transition-all duration-500"
                style={{
                  background: `conic-gradient(#FFFFFF ${pctKcal}%, rgba(255,255,255,0.24) ${pctKcal}% 100%)`
                }}
              >
                <div
                  className={`w-[66px] h-[66px] rounded-full flex flex-col items-center justify-center ${
                    isOver ? 'bg-rose-600' : 'bg-cobalt'
                  }`}
                >
                  <span className="text-base font-extrabold text-white tabular-nums leading-none">
                    {Math.round((totals.kcal / Math.max(1, targets.kcal)) * 100)}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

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
            className="liquid-glass-btn flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold active:scale-95 transition"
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
            meals.map(meal => {
              const saved = isMealSaved(meal.name);
              return (
                <div
                  key={meal.id}
                  className="ios-fade-up segment-card p-3.5 space-y-2.5"
                >
                  {/* Top Row: Illustration + Full Name/Time + Calories */}
                  <div className="flex items-start gap-3">
                    <FoodBadge art={meal.art} name={meal.name} sizeClass="w-11 h-11" iconSize="text-xl" />

                    <div className="flex-1 min-w-0">
                      <div className="text-[14px] font-bold text-obsidian leading-snug line-clamp-2">
                        {meal.name}
                      </div>
                      <div className="text-[11px] font-medium text-slate-400 tabular-nums mt-0.5">
                        {meal.time}
                        {meal.grams ? ` · ${Math.round(meal.grams)}g` : ''}
                      </div>
                    </div>

                    <div className="text-right shrink-0 pl-1">
                      <div className="text-[16px] font-extrabold text-obsidian tabular-nums leading-tight">
                        {meal.kcal}
                      </div>
                      <div className="text-[10px] font-medium text-slate-400">kcal</div>
                    </div>
                  </div>

                  {/* Bottom Row: Single-Line Macro Pills + Save/Edit/Delete Buttons */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-1.5 tabular-nums flex-wrap">
                      <span className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-600 font-semibold text-[10.5px] leading-none">
                        {meal.p}g P
                      </span>
                      <span className="px-2 py-1 rounded-lg bg-yellow-50 text-yellow-600 font-semibold text-[10.5px] leading-none">
                        {meal.c}g C
                      </span>
                      <span className="px-2 py-1 rounded-lg bg-orange-50 text-orange-600 font-semibold text-[10.5px] leading-none">
                        {meal.f}g F
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleSaveMeal(meal)}
                        title={saved ? 'Saved in Favorites' : 'Save meal'}
                        aria-label={saved ? 'Remove from saved' : 'Save meal'}
                        className={`w-8 h-8 rounded-xl flex items-center justify-center active:scale-90 transition ${
                          saved
                            ? 'bg-rose-50 text-rose-500'
                            : 'bg-frost text-slate-400'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditMeal(meal)}
                        title="Edit meal"
                        aria-label="Edit meal"
                        className="w-8 h-8 rounded-xl bg-frost text-slate-500 flex items-center justify-center active:scale-90 transition"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMeal(meal.id)}
                        title="Remove entry"
                        aria-label="Remove meal"
                        className="w-8 h-8 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center active:scale-90 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Recommended Meals with Real Food Photos & Dedicated Recipes Browser */}
      <div className="space-y-2 pt-0.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-extrabold text-obsidian">Recommended</h3>
          <button
            type="button"
            onClick={() => setShowRecipesPage(true)}
            className="liquid-glass-btn text-[11px] font-bold px-3 py-1 rounded-full active:scale-95 transition"
          >
            See all
          </button>
        </div>
        {recipes.length > 0 ? (
          <div className="flex gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {recipes.map(recipe => (
              <button
                key={recipe.id}
                onClick={() => setActiveRecipe(recipe)}
                className="segment-card w-[168px] shrink-0 overflow-hidden text-left active:scale-[0.98] transition-transform"
              >
                <div className="relative h-24 w-full bg-slate-100 overflow-hidden">
                  <img
                    src={recipe.imageUrl}
                    alt={recipe.name}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-sm text-white text-[9.5px] font-bold tabular-nums">
                    {recipe.kcal} kcal
                  </span>
                </div>
                <div className="p-2.5 space-y-1">
                  <div className="text-[12.5px] font-bold text-obsidian truncate leading-tight">
                    {recipe.name}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-semibold tabular-nums">
                    <span>{recipe.area}</span>
                    <span className="text-emerald-600">{recipe.p}g P</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : recommended.length === 0 ? (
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
                <button
                  onClick={() => setActiveFood(food)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left"
                >
                  <FoodBadge art={food.art} name={food.name} sizeClass="w-10 h-10" iconSize="text-xl" />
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
                        {food.p}g P
                      </span>
                    </div>
                  </div>
                </button>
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

      {/* Dedicated Full-Screen Recommended Meals & Recipes Page (not in navbar) */}
      {showRecipesPage &&
        createPortal(
          <div className="ios-backdrop-in fixed inset-0 z-[65] bg-frost flex flex-col">
            <div className="sheet-slide-up w-full max-w-[412px] mx-auto h-full flex flex-col">
              {/* Top Header */}
              <div className="px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 flex items-center justify-between shrink-0 border-b border-slate-200/60 bg-frost">
                <div>
                  <h2 className="text-[20px] font-extrabold tracking-tight text-obsidian leading-tight">
                    Recommended
                  </h2>
                  <p className="text-[11px] text-slate-400 font-medium tabular-nums">
                    {remaining.kcal} kcal · {remaining.protein}g protein left today
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRecipesPage(false)}
                  aria-label="Close Recommended"
                  className="w-9 h-9 rounded-full bg-white border border-slate-900/5 shadow-xs flex items-center justify-center text-obsidian active:scale-95 transition"
                >
                  <X className="w-4 h-4 stroke-[2.4]" />
                </button>
              </div>

              {/* Filter Pills */}
              <div className="px-4 pt-3 pb-2 shrink-0">
                <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-white shadow-xs">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'human', label: 'Chef Recipes' },
                      { id: 'ai', label: 'AI Picks' }
                    ] as const
                  ).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRecipesFilter(opt.id)}
                      className={`py-1.5 rounded-full text-xs font-bold transition ${
                        recipesFilter === opt.id
                          ? 'bg-cobalt text-white shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrollable Grid */}
              <div className="flex-1 overflow-y-auto phone-scroll px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-2 space-y-4">
                {(recipesFilter === 'all' || recipesFilter === 'ai') && recommended.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 px-1">
                      <Sparkles className="w-3.5 h-3.5 text-violet-500" />
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Matched for your macros
                      </h3>
                    </div>
                    <div className="space-y-2">
                      {recommended.map(food => (
                        <div
                          key={food.id}
                          className="segment-card p-3 flex items-center justify-between gap-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => setActiveFood(food)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left"
                          >
                            <FoodBadge art={food.art} name={food.name} sizeClass="w-11 h-11" iconSize="text-xl" />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[13px] font-bold text-obsidian truncate">
                                  {food.name.split(',')[0]}
                                </span>
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-600 text-[9px] font-extrabold leading-none shrink-0">
                                  <Sparkles className="w-2.5 h-2.5" />
                                  AI
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 text-[10px] font-semibold tabular-nums">
                                <span className="text-orange-600">{food.kcal} kcal</span>
                                <span className="text-emerald-600">{food.p}g P</span>
                                <span className="text-yellow-600">{food.c}g C</span>
                                <span className="text-orange-500">{food.f}g F</span>
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickLogFood(food)}
                            className="w-8 h-8 rounded-full bg-cobalt text-white flex items-center justify-center shrink-0 active:scale-90 transition shadow-xs"
                          >
                            <Plus className="w-4 h-4 stroke-[2.5]" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(recipesFilter === 'all' || recipesFilter === 'human') && recipes.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                      Human Recipes
                    </h3>
                    <div className="grid grid-cols-2 gap-2.5">
                      {recipes.map(recipe => (
                        <button
                          key={recipe.id}
                          type="button"
                          onClick={() => setActiveRecipe(recipe)}
                          className="segment-card overflow-hidden text-left active:scale-[0.98] transition-transform"
                        >
                          <div className="relative h-28 w-full bg-slate-100 overflow-hidden">
                            <img
                              src={recipe.imageUrl}
                              alt={recipe.name}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-sm text-white text-[9.5px] font-bold tabular-nums">
                              {recipe.kcal} kcal
                            </span>
                          </div>
                          <div className="p-2.5 space-y-1">
                            <div className="text-[12.5px] font-bold text-obsidian line-clamp-2 leading-tight">
                              {recipe.name}
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-slate-400 font-semibold tabular-nums">
                              <span>{recipe.area}</span>
                              <span className="text-emerald-600">{recipe.p}g P</span>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Real Recipe Details Modal (Smooth Fullscreen iOS Sheet) */}
      {activeRecipe &&
        createPortal(
          <div
            className="ios-backdrop-in fixed inset-0 z-[80] flex items-end md:items-center justify-center bg-obsidian/45 backdrop-blur-sm"
            onClick={() => setActiveRecipe(null)}
          >
            <div
              onClick={e => e.stopPropagation()}
              className="sheet-slide-up w-full max-w-[412px] h-[100dvh] md:h-[90dvh] bg-white md:rounded-[30px] overflow-hidden flex flex-col shadow-2xl"
            >
            <div className="relative h-48 w-full bg-slate-100 shrink-0">
              <img
                src={activeRecipe.imageUrl}
                alt={activeRecipe.name}
                className="w-full h-full object-cover"
              />
              <button
                onClick={() => toggleSaveRecipe(activeRecipe)}
                aria-label={isMealSaved(activeRecipe.name) ? 'Remove from saved' : 'Save recipe'}
                className={`absolute top-3 left-3 w-9 h-9 rounded-full backdrop-blur-md flex items-center justify-center active:scale-95 transition ${
                  isMealSaved(activeRecipe.name)
                    ? 'bg-rose-500 text-white'
                    : 'bg-black/50 text-white'
                }`}
              >
                <Heart className={`w-4 h-4 ${isMealSaved(activeRecipe.name) ? 'fill-current' : ''}`} />
              </button>
              <button
                onClick={() => setActiveRecipe(null)}
                aria-label="Close recipe"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center active:scale-95 transition"
              >
                <X className="w-4 h-4" />
              </button>
              <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-sm text-white text-[10.5px] font-bold">
                {activeRecipe.area} · {activeRecipe.category}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto phone-scroll p-4 space-y-3.5">
              <div>
                <h3 className="text-[19px] font-extrabold text-obsidian leading-tight">
                  {activeRecipe.name}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Estimated nutrition per {activeRecipe.servingGrams}g serving
                </p>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                <div className="p-2 rounded-2xl bg-orange-50">
                  <div className="text-[10px] font-semibold text-orange-600">kcal</div>
                  <div className="text-sm font-extrabold text-orange-700">{activeRecipe.kcal}</div>
                </div>
                <div className="p-2 rounded-2xl bg-emerald-50">
                  <div className="text-[10px] font-semibold text-emerald-600">Protein</div>
                  <div className="text-sm font-extrabold text-emerald-700">{activeRecipe.p}g</div>
                </div>
                <div className="p-2 rounded-2xl bg-yellow-50">
                  <div className="text-[10px] font-semibold text-yellow-600">Carbs</div>
                  <div className="text-sm font-extrabold text-yellow-700">{activeRecipe.c}g</div>
                </div>
                <div className="p-2 rounded-2xl bg-orange-50">
                  <div className="text-[10px] font-semibold text-orange-600">Fat</div>
                  <div className="text-sm font-extrabold text-orange-700">{activeRecipe.f}g</div>
                </div>
              </div>

              {activeRecipe.ingredients.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-extrabold text-obsidian">Ingredients</h4>
                  <ul className="space-y-1 text-xs text-slate-600">
                    {activeRecipe.ingredients.map((ing, i) => (
                      <li key={i} className="px-3 py-1.5 rounded-xl bg-frost">
                        {ing}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {activeRecipe.instructions && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-extrabold text-obsidian">Instructions</h4>
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                    {activeRecipe.instructions}
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 pt-2 border-t border-slate-100 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                onClick={() => {
                  onQuickLogFood({
                    id: activeRecipe.id,
                    name: activeRecipe.name,
                    art: 'ph-bowl-food',
                    brand: 'Chef Recipe',
                    category: activeRecipe.category,
                    serving: `${activeRecipe.servingGrams}g`,
                    servingGrams: activeRecipe.servingGrams,
                    kcal: activeRecipe.kcal,
                    p: activeRecipe.p,
                    c: activeRecipe.c,
                    f: activeRecipe.f,
                    fiber: 3,
                    potassium: 0,
                    iron: 0,
                    verified: true,
                    upc: null,
                    nutriGrade: 'A',
                    sugar: 0,
                    sodium: 0
                  });
                  setActiveRecipe(null);
                }}
                className="w-full py-3.5 rounded-full bg-cobalt text-white text-sm font-bold shadow-md active:scale-95 transition"
              >
                Log Recipe ({activeRecipe.kcal} kcal)
              </button>
            </div>
          </div>
          </div>,
          document.body
        )}

      {/* Recommended Food Quick Details Modal (Portaled to body) */}
      {activeFood &&
        createPortal(
          <div
            className="ios-backdrop-in fixed inset-0 z-[80] flex items-end md:items-center justify-center bg-obsidian/45 backdrop-blur-sm"
            onClick={() => setActiveFood(null)}
          >
          <div
            onClick={e => e.stopPropagation()}
            className="sheet-slide-up w-full max-w-[412px] bg-white rounded-t-[30px] md:rounded-[30px] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <FoodBadge
                  art={activeFood.art}
                  name={activeFood.name}
                  sizeClass="w-12 h-12"
                  iconSize="text-2xl"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-cobalt">{activeFood.brand}</div>
                  <h3 className="text-base font-extrabold text-obsidian leading-tight">
                    {activeFood.name}
                  </h3>
                  <div className="text-[11px] text-slate-400">{activeFood.serving}</div>
                </div>
              </div>
              <button
                onClick={() => setActiveFood(null)}
                className="w-8 h-8 rounded-full bg-frost text-slate-500 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
              <div className="p-2 rounded-2xl bg-orange-50">
                <div className="text-[10px] font-semibold text-orange-600">kcal</div>
                <div className="text-sm font-extrabold text-orange-700">{activeFood.kcal}</div>
              </div>
              <div className="p-2 rounded-2xl bg-emerald-50">
                <div className="text-[10px] font-semibold text-emerald-600">Protein</div>
                <div className="text-sm font-extrabold text-emerald-700">{activeFood.p}g</div>
              </div>
              <div className="p-2 rounded-2xl bg-yellow-50">
                <div className="text-[10px] font-semibold text-yellow-600">Carbs</div>
                <div className="text-sm font-extrabold text-yellow-700">{activeFood.c}g</div>
              </div>
              <div className="p-2 rounded-2xl bg-orange-50">
                <div className="text-[10px] font-semibold text-orange-600">Fat</div>
                <div className="text-sm font-extrabold text-orange-700">{activeFood.f}g</div>
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-violet-50/70 border border-violet-200/60 space-y-1">
              <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-violet-600">
                <Sparkles className="w-3 h-3" />
                <span>Quick Prep</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{getAiPrepNote(activeFood)}</p>
            </div>
            <button
              onClick={() => {
                onQuickLogFood(activeFood);
                setActiveFood(null);
              }}
              className="w-full py-3 rounded-full bg-cobalt text-white text-sm font-bold shadow-md active:scale-95 transition"
            >
              Log {activeFood.serving}
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Selected Day Nutrition & Meals Bubble Modal (does NOT change Home date) */}
      {bubbleDay && (() => {
        const hasLogged = bubbleDay.meals.length > 0 && bubbleDay.totals.kcal > 0;
        const bPct = hasLogged
          ? Math.min(100, Math.round((bubbleDay.totals.kcal / Math.max(1, bubbleDay.targets.kcal)) * 100))
          : 0;
        return (
          <div
            className="fixed inset-0 z-50 w-full h-[100dvh] flex items-center justify-center p-4 bg-obsidian/30 backdrop-blur-md"
            onClick={() => setBubbleDay(null)}
          >
            <div
              onClick={e => e.stopPropagation()}
              className="ios-fade-up w-full max-w-[368px] max-h-[80dvh] rounded-[30px] bg-white shadow-2xl border border-slate-200/70 flex flex-col overflow-hidden"
            >
              {/* Date Header */}
              <div className="px-4 py-3 border-b border-slate-200/90 flex items-center justify-between shrink-0">
                <h3 className="text-[15px] font-extrabold text-obsidian">
                  {formatDateLabel(bubbleDay.date)}
                </h3>
                <button
                  onClick={() => setBubbleDay(null)}
                  className="w-7 h-7 rounded-full bg-frost text-slate-500 flex items-center justify-center active:scale-95 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Nutrition Section */}
              <div className="px-4 py-3.5 space-y-2.5 border-b border-slate-200/90 shrink-0">
                <div className="hero-obsidian-card px-4 py-3 rounded-[20px] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-semibold text-white/75">Calories Logged</div>
                    <div className="flex items-baseline gap-1.5 mt-0.5 tabular-nums">
                      <span className="text-[26px] font-extrabold tracking-tight text-white leading-none">
                        {bubbleDay.totals.kcal.toLocaleString()}
                      </span>
                      <span className="text-xs font-semibold text-white/80">kcal</span>
                    </div>
                  </div>
                  <div
                    className="w-12 h-12 rounded-full flex items-center justify-center shrink-0"
                    style={{
                      background: `conic-gradient(#FFFFFF ${bPct}%, rgba(255,255,255,0.24) ${bPct}% 100%)`
                    }}
                  >
                    <div className="w-[38px] h-[38px] rounded-full bg-cobalt flex items-center justify-center">
                      <span className="text-[10px] font-extrabold text-white tabular-nums leading-none">
                        {bPct}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Compact Macro Pills */}
                <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
                  <div className="py-1.5 px-2 rounded-xl bg-emerald-50 border border-emerald-200/90">
                    <div className="text-[9.5px] font-semibold text-emerald-600/90 leading-tight">
                      Protein
                    </div>
                    <div className="text-xs font-extrabold text-emerald-700 leading-tight mt-0.5">
                      {Math.round(bubbleDay.totals.protein)}g
                    </div>
                  </div>
                  <div className="py-1.5 px-2 rounded-xl bg-yellow-50 border border-yellow-200/90">
                    <div className="text-[9.5px] font-semibold text-yellow-600/90 leading-tight">
                      Carbs
                    </div>
                    <div className="text-xs font-extrabold text-yellow-700 leading-tight mt-0.5">
                      {Math.round(bubbleDay.totals.carbs)}g
                    </div>
                  </div>
                  <div className="py-1.5 px-2 rounded-xl bg-orange-50 border border-orange-200/90">
                    <div className="text-[9.5px] font-semibold text-orange-600/90 leading-tight">
                      Fat
                    </div>
                    <div className="text-xs font-extrabold text-orange-700 leading-tight mt-0.5">
                      {Math.round(bubbleDay.totals.fat)}g
                    </div>
                  </div>
                </div>
              </div>

              {/* Logged Meals Section */}
              <div className="px-4 py-3 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {bubbleDay.meals.length === 0 ? (
                  <div className="py-2 text-center text-[11px] font-semibold text-slate-400">
                    No logged meals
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

              {onOpenAddForDate && (
                <div className="px-4 pb-4 pt-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const target = bubbleDay.date;
                      setBubbleDay(null);
                      onOpenAddForDate(target);
                    }}
                    className="w-full py-2.5 rounded-full bg-cobalt text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Add Meal to {formatDateLabel(bubbleDay.date)}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Edit Logged Meal Modal (Portaled to body) */}
      {editingMeal &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-obsidian/45 backdrop-blur-sm"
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
                  <span className="text-[11px] font-bold text-slate-400 px-1">
                    Grams <span className="font-medium text-cobalt/80">· auto-scales</span>
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={editDraft.grams}
                    onChange={e => handleEditGramsChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-2xl bg-frost font-bold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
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
        </div>,
        document.body
      )}
    </div>
  );
}
