import { ChevronLeft, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { kryoApi } from '../api/client';
import type { FoodItem, ParsedNaturalItem, ScreenId } from '../types';
import { FoodBadge } from './FoodBadge';

interface QuickAddCustomScreenProps {
  initialFocus?: 'ai' | 'custom';
  onNavigate: (screen: ScreenId) => void;
  onLogParsedMeal: (items: ParsedNaturalItem[], label: string, source: string) => Promise<void>;
  onSaveAndLogCustomMeal: (name: string, items: ParsedNaturalItem[]) => Promise<void>;
  onQuickLogStaple: (staple: {
    name: string;
    art: string;
    kcal: number;
    p: number;
    c: number;
    f: number;
  }) => Promise<void>;
}

const QUICK_STAPLE_CHIPS = [
  { name: 'Eggs & Toast', art: 'ph-egg-crack', kcal: 295, p: 18, c: 24, f: 13 },
  { name: 'Whey Shaker', art: 'ph-brandy', kcal: 130, p: 27, c: 2, f: 1.5 },
  { name: 'Oats & Banana', art: 'ph-grains', kcal: 380, p: 14, c: 64, f: 7 },
  { name: 'Cold Brew Latte', art: 'ph-coffee', kcal: 65, p: 2, c: 9, f: 2 }
];

export function QuickAddCustomScreen({
  onNavigate,
  onLogParsedMeal,
  onSaveAndLogCustomMeal,
  onQuickLogStaple
}: QuickAddCustomScreenProps) {
  const [prompt, setPrompt] = useState('200g grilled chicken breast and 150g jasmine rice');
  const [parsedItems, setParsedItems] = useState<ParsedNaturalItem[]>([
    { name: 'Chicken Breast, Grilled', art: 'ph-fork-knife', grams: 200, kcal: 330, p: 62, c: 0, f: 7 },
    { name: 'Jasmine Rice, Cooked', art: 'ph-bowl-food', grams: 150, kcal: 195, p: 4, c: 42, f: 0.5 }
  ]);
  const [parsing, setParsing] = useState(false);

  const [customMealName, setCustomMealName] = useState('Post-Workout Power Bowl');
  const [customMealItems, setCustomMealItems] = useState<ParsedNaturalItem[]>([
    { name: 'Chicken Breast, Grilled', art: 'ph-fork-knife', grams: 180, kcal: 297, p: 55.8, c: 0, f: 6.5 },
    { name: 'Hass Avocado Halves', art: 'ph-avocado', grams: 60, kcal: 96, p: 1.2, c: 5.1, f: 8.8 }
  ]);
  const [dbFoods, setDbFoods] = useState<FoodItem[]>([]);
  const [savedMeals, setSavedMeals] = useState<
    Array<{
      id: string;
      name: string;
      art: string;
      items: ParsedNaturalItem[];
      totalGrams: number;
      totalKcal: number;
    }>
  >([]);
  const [showIngredientPicker, setShowIngredientPicker] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  useEffect(() => {
    kryoApi
      .searchFoods('', 'Verified DB')
      .then(res => setDbFoods(res.items))
      .catch(() => {});
    kryoApi
      .getCustomMeals()
      .then(res => setSavedMeals(res.items))
      .catch(() => {});
  }, []);

  async function handleParsePrompt() {
    if (!prompt.trim()) return;
    setParsing(true);
    setParseError(null);
    try {
      const res = await kryoApi.parseNaturalLog(prompt);
      setParsedItems(res.items);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Could not parse meal');
    } finally {
      setParsing(false);
    }
  }

  const adjustCustomIngredientGrams = (idx: number, delta: number) => {
    setCustomMealItems(prev =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const nextGrams = Math.max(10, item.grams + delta);
        const ratio = nextGrams / Math.max(1, item.grams);
        return {
          ...item,
          grams: nextGrams,
          kcal: Math.round(item.kcal * ratio),
          p: Math.round(item.p * ratio * 10) / 10,
          c: Math.round(item.c * ratio * 10) / 10,
          f: Math.round(item.f * ratio * 10) / 10
        };
      })
    );
  };

  const totalQuickKcal = parsedItems.reduce((s, i) => s + i.kcal, 0);
  const totalCustomKcal = customMealItems.reduce((s, i) => s + i.kcal, 0);

  const addIngredientFromDb = (food: FoodItem) => {
    setCustomMealItems(prev => [
      ...prev,
      {
        name: food.name,
        art: food.art,
        grams: food.servingGrams,
        kcal: food.kcal,
        p: food.p,
        c: food.c,
        f: food.f
      }
    ]);
    setShowIngredientPicker(false);
  };

  const removeCustomIngredient = (idx: number) => {
    setCustomMealItems(prev => prev.filter((_, i) => i !== idx));
  };

  return (
    <div className="p-4 pb-6 space-y-4 bg-frost min-h-full">
      <div className="flex items-center justify-between pt-0.5">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => onNavigate('add-meal')}
            className="w-9 h-9 rounded-full bg-white shadow-xs flex items-center justify-center text-obsidian active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.4]" />
          </button>
          <h2 className="text-[20px] font-extrabold tracking-tight text-obsidian">
            AI &amp; Recipes
          </h2>
        </div>
        <button
          onClick={() => onNavigate('dashboard')}
          className="px-3.5 py-1.5 rounded-full bg-white shadow-xs text-xs font-bold text-obsidian"
        >
          Done
        </button>
      </div>

      {/* AI Description Card */}
      <div className="ios-fade-up hero-obsidian-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-white" />
            <span className="text-xs font-bold text-white">AI Meal Description</span>
          </div>
          <button
            onClick={handleParsePrompt}
            className="px-3 py-1 rounded-full bg-white/20 text-white text-[11px] font-bold hover:bg-white/30 active:scale-95 transition"
          >
            {parsing ? 'Parsing...' : 'Analyze'}
          </button>
        </div>

        <textarea
          rows={2}
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          placeholder="e.g. 200g grilled chicken breast and 150g jasmine rice"
          className="w-full p-3.5 rounded-2xl bg-white/15 border border-white/20 text-xs font-medium text-white placeholder-white/60 focus:outline-none focus:bg-white/20"
        />

        <div className="flex items-center justify-between text-xs text-white/85 gap-2">
          <span className="truncate">
            {parsedItems.length
              ? parsedItems.map(i => `${i.name.split(',')[0]} (${i.grams}g)`).join(' + ')
              : 'Tap Analyze'}
          </span>
          <span className="font-extrabold text-white shrink-0 tabular-nums">
            {totalQuickKcal} kcal
          </span>
        </div>

        {parseError && <div className="text-xs text-amber-200">{parseError}</div>}

        <button
          disabled={parsedItems.length === 0}
          onClick={() =>
            onLogParsedMeal(
              parsedItems,
              parsedItems.map(i => i.name.split(',')[0]).join(' & '),
              'AI QUICK'
            )
          }
          className="w-full py-2.5 rounded-full bg-white text-cobalt font-extrabold text-xs active:scale-95 transition shadow-sm"
        >
          Log Meal ({totalQuickKcal} kcal)
        </button>
      </div>

      {/* Custom Meal Builder */}
      <div className="ios-fade-up segment-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FoodBadge art="ph-cooking-pot" sizeClass="w-8 h-8" iconSize="text-lg" />
            <span className="text-sm font-extrabold text-obsidian">Custom Meal</span>
          </div>
          <span className="text-xs font-extrabold text-cobalt tabular-nums">
            {totalCustomKcal} kcal
          </span>
        </div>

        <input
          type="text"
          value={customMealName}
          onChange={e => setCustomMealName(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-2xl bg-frost text-xs font-bold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/25"
        />

        <div className="space-y-2">
          {customMealItems.map((item, idx) => (
            <div
              key={`${item.name}-${idx}`}
              className="p-2.5 rounded-2xl bg-frost flex items-center justify-between text-xs gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FoodBadge art={item.art} sizeClass="w-8 h-8" iconSize="text-base" />
                <span className="font-semibold text-obsidian truncate">
                  {item.name.split(',')[0]}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => adjustCustomIngredientGrams(idx, -10)}
                  className="w-6 h-6 rounded-full bg-white text-obsidian text-xs font-bold shadow-xs"
                >
                  −
                </button>
                <span className="text-[11px] font-semibold text-slate-600 tabular-nums min-w-[66px] text-center">
                  {item.grams}g · <strong className="text-obsidian">{item.kcal}</strong>
                </span>
                <button
                  onClick={() => adjustCustomIngredientGrams(idx, 10)}
                  className="w-6 h-6 rounded-full bg-white text-obsidian text-xs font-bold shadow-xs"
                >
                  +
                </button>
                <button
                  onClick={() => removeCustomIngredient(idx)}
                  className="text-slate-400 hover:text-obsidian ml-0.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <button
          onClick={() => setShowIngredientPicker(v => !v)}
          className="w-full py-2.5 rounded-full bg-cobalt-soft text-cobalt text-xs font-bold hover:bg-cobalt-tint transition flex items-center justify-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showIngredientPicker ? 'Close Picker' : 'Add Ingredient'}</span>
        </button>

        {showIngredientPicker && (
          <div className="max-h-40 overflow-y-auto phone-scroll space-y-1.5 p-2 rounded-2xl bg-frost">
            {dbFoods.map(f => (
              <button
                key={f.id}
                onClick={() => addIngredientFromDb(f)}
                className="w-full p-2 rounded-xl bg-white shadow-xs flex items-center justify-between text-left text-xs"
              >
                <span className="font-semibold text-obsidian truncate pr-2">{f.name}</span>
                <span className="text-[11px] font-bold text-cobalt shrink-0 tabular-nums">
                  {f.kcal} kcal
                </span>
              </button>
            ))}
          </div>
        )}

        <button
          disabled={customMealItems.length === 0}
          onClick={() => onSaveAndLogCustomMeal(customMealName || 'Custom Meal', customMealItems)}
          className="w-full py-3 rounded-full bg-obsidian disabled:opacity-50 text-white font-bold text-xs active:scale-95 transition"
        >
          Save &amp; Log ({totalCustomKcal} kcal)
        </button>
      </div>

      {/* Saved Recipes */}
      {savedMeals.length > 0 && (
        <div className="space-y-2 ios-fade-up">
          <h3 className="text-sm font-extrabold text-obsidian px-1">Saved Recipes</h3>
          <div className="space-y-2">
            {savedMeals.map(recipe => (
              <div
                key={recipe.id}
                className="segment-card p-3 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FoodBadge art={recipe.art} sizeClass="w-10 h-10" iconSize="text-xl" />
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-obsidian truncate">{recipe.name}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {recipe.totalGrams}g · {recipe.totalKcal} kcal
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => onLogParsedMeal(recipe.items, recipe.name, 'CUSTOM MEAL')}
                  className="px-3.5 py-1.5 rounded-full bg-cobalt text-white text-[11px] font-bold active:scale-95 transition shrink-0"
                >
                  Log
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 1-Tap Staples */}
      <div className="space-y-2 ios-fade-up">
        <h3 className="text-sm font-extrabold text-obsidian px-1">Quick Staples</h3>
        <div className="grid grid-cols-2 gap-2.5">
          {QUICK_STAPLE_CHIPS.map(chip => (
            <button
              key={chip.name}
              onClick={() => onQuickLogStaple(chip)}
              className="segment-card p-3 flex items-center gap-2.5 text-left active:scale-[0.97] transition"
            >
              <FoodBadge art={chip.art} sizeClass="w-10 h-10" iconSize="text-xl" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-obsidian truncate">{chip.name}</div>
                <div className="text-[11px] text-cobalt font-semibold tabular-nums mt-0.5">
                  {chip.kcal} kcal
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
