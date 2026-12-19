import {
  Camera,
  Check,
  ChevronLeft,
  Plus,
  ScanBarcode,
  Search,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  X
} from 'lucide-react';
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

const EXAMPLE_PROMPTS = [
  '2 boiled eggs and avocado toast',
  '200g grilled chicken and rice',
  'Greek yogurt with berries & honey',
  'Protein shake with banana'
];

export function QuickAddCustomScreen({
  initialFocus = 'ai',
  onNavigate,
  onLogParsedMeal,
  onSaveAndLogCustomMeal
}: QuickAddCustomScreenProps) {
  const isCustom = initialFocus === 'custom';

  // AI Describe state — starts completely empty
  const [prompt, setPrompt] = useState('');
  const [parsedItems, setParsedItems] = useState<ParsedNaturalItem[]>([]);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [loggingAi, setLoggingAi] = useState(false);

  // Custom Meal state — starts completely empty
  const [customMealName, setCustomMealName] = useState('');
  const [customMealItems, setCustomMealItems] = useState<ParsedNaturalItem[]>([]);
  const [dbFoods, setDbFoods] = useState<FoodItem[]>([]);
  const [ingredientQuery, setIngredientQuery] = useState('');
  const [showIngredientPicker, setShowIngredientPicker] = useState(false);
  const [savingCustom, setSavingCustom] = useState(false);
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

  useEffect(() => {
    if (!isCustom) return;
    kryoApi
      .searchFoods('', 'Foods')
      .then(res => setDbFoods(res.items))
      .catch(() => {});
    kryoApi
      .getCustomMeals()
      .then(res => setSavedMeals(res.items))
      .catch(() => {});
  }, [isCustom]);

  async function handleParsePrompt(textOverride?: string) {
    const query = (textOverride ?? prompt).trim();
    if (!query) return;
    if (textOverride) setPrompt(textOverride);
    setParsing(true);
    setParseError(null);
    try {
      const res = await kryoApi.parseNaturalLog(query);
      setParsedItems(res.items || []);
      if (!res.items || res.items.length === 0) {
        setParseError('No foods matched. Try including quantities like "2 eggs" or "150g rice".');
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Could not analyze meal');
    } finally {
      setParsing(false);
    }
  }

  const adjustParsedGrams = (idx: number, delta: number) => {
    setParsedItems(prev =>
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

  const addIngredientFromDb = (food: FoodItem) => {
    setCustomMealItems(prev => [
      ...prev,
      {
        name: food.name,
        art: food.art,
        grams: food.servingGrams || 100,
        kcal: food.kcal,
        p: food.p,
        c: food.c,
        f: food.f
      }
    ]);
    setShowIngredientPicker(false);
    setIngredientQuery('');
  };

  const filteredFoods = dbFoods.filter(f =>
    f.name.toLowerCase().includes(ingredientQuery.trim().toLowerCase())
  );

  const aiTotals = parsedItems.reduce(
    (acc, i) => ({
      kcal: acc.kcal + i.kcal,
      p: acc.p + i.p,
      c: acc.c + i.c,
      f: acc.f + i.f
    }),
    { kcal: 0, p: 0, c: 0, f: 0 }
  );

  const customTotals = customMealItems.reduce(
    (acc, i) => ({
      kcal: acc.kcal + i.kcal,
      p: acc.p + i.p,
      c: acc.c + i.c,
      f: acc.f + i.f
    }),
    { kcal: 0, p: 0, c: 0, f: 0 }
  );

  const ModeBar = () => (
    <div className="flex items-center gap-1 p-1 rounded-full bg-white shadow-xs border border-slate-900/5">
      <button
        onClick={() => onNavigate('ai-photo')}
        className="flex-1 py-1.5 rounded-full text-[11px] font-semibold text-slate-500 flex items-center justify-center gap-1 active:scale-95 transition"
      >
        <Camera className="w-3.5 h-3.5" />
        <span>Photo</span>
      </button>
      <button
        onClick={() => onNavigate('barcode')}
        className="flex-1 py-1.5 rounded-full text-[11px] font-semibold text-slate-500 flex items-center justify-center gap-1 active:scale-95 transition"
      >
        <ScanBarcode className="w-3.5 h-3.5" />
        <span>Barcode</span>
      </button>
      <button
        onClick={() => onNavigate('quick-add')}
        className={`flex-1 py-1.5 rounded-full text-[11px] font-bold flex items-center justify-center gap-1 transition ${
          !isCustom ? 'bg-cobalt text-white shadow-xs' : 'text-slate-500'
        }`}
      >
        <Sparkles className="w-3.5 h-3.5" />
        <span>AI</span>
      </button>
      <button
        onClick={() => onNavigate('custom-meal')}
        className={`flex-1 py-1.5 rounded-full text-[11px] font-bold flex items-center justify-center gap-1 transition ${
          isCustom ? 'bg-cobalt text-white shadow-xs' : 'text-slate-500'
        }`}
      >
        <UtensilsCrossed className="w-3.5 h-3.5" />
        <span>Custom</span>
      </button>
    </div>
  );

  // ============ AI DESCRIBE SCREEN ============
  if (!isCustom) {
    return (
      <div className="p-4 pb-6 space-y-4 bg-frost min-h-full">
        <div className="flex items-center justify-between pt-0.5">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => onNavigate('add-meal')}
              aria-label="Back to Add Meal"
              className="w-9 h-9 rounded-full bg-white border border-slate-900/5 shadow-xs flex items-center justify-center text-obsidian active:scale-95 transition"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.4]" />
            </button>
            <h2 className="text-[22px] font-extrabold tracking-tight text-obsidian leading-none">
              AI Describe
            </h2>
          </div>
          <button
            onClick={() => onNavigate('dashboard')}
            aria-label="Close"
            className="w-9 h-9 rounded-full bg-white border border-slate-900/5 shadow-xs flex items-center justify-center text-obsidian active:scale-95 transition"
          >
            <X className="w-4 h-4 stroke-[2.4]" />
          </button>
        </div>

        <ModeBar />

        {/* Clean Empty Input Card */}
        <div className="segment-card p-4 space-y-3 ios-fade-up">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="text-sm font-extrabold text-obsidian">What did you eat?</span>
            </div>
            {prompt && (
              <button
                onClick={() => {
                  setPrompt('');
                  setParsedItems([]);
                  setParseError(null);
                }}
                className="text-[11px] font-bold text-slate-400 hover:text-obsidian"
              >
                Clear
              </button>
            )}
          </div>

          <textarea
            rows={4}
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            placeholder="Describe your meal naturally, e.g. 200g grilled salmon, 150g jasmine rice and half an avocado..."
            className="w-full p-3.5 rounded-2xl bg-frost text-[13.5px] font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30 resize-none leading-relaxed"
          />

          <button
            disabled={parsing || !prompt.trim()}
            onClick={() => handleParsePrompt()}
            className="w-full py-3 rounded-full bg-cobalt disabled:opacity-45 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition"
          >
            <Sparkles className="w-4 h-4" />
            <span>{parsing ? 'Analyzing meal...' : 'Analyze Meal'}</span>
          </button>

          {parseError && (
            <div className="p-3 rounded-2xl bg-amber-50 text-amber-800 text-xs font-semibold">
              {parseError}
            </div>
          )}
        </div>

        {/* Example Suggestions (only shown before analysis) */}
        {parsedItems.length === 0 && (
          <div className="space-y-2 ios-fade-up">
            <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Try an example
            </div>
            <div className="flex flex-wrap gap-2">
              {EXAMPLE_PROMPTS.map(ex => (
                <button
                  key={ex}
                  onClick={() => handleParsePrompt(ex)}
                  className="px-3.5 py-2 rounded-full bg-white border border-slate-900/5 shadow-xs text-[12px] font-semibold text-obsidian active:scale-95 transition"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Parsed Results Card (only after analysis) */}
        {parsedItems.length > 0 && (
          <div className="segment-card p-4 space-y-3.5 sheet-slide-up">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[16px] font-extrabold text-obsidian">Detected Breakdown</h3>
                <p className="text-[11px] text-slate-500">Adjust grams if needed</p>
              </div>
              <div className="px-3 py-1.5 rounded-2xl bg-orange-50 text-orange-700 font-extrabold text-sm tabular-nums flex items-center gap-1">
                <i className="ph-duotone ph-fire text-base text-orange-500" />
                {Math.round(aiTotals.kcal)}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
              <div className="p-2 rounded-2xl bg-emerald-50">
                <div className="text-[10px] font-semibold text-emerald-600">Protein</div>
                <div className="text-xs font-extrabold text-emerald-700 mt-0.5">
                  {aiTotals.p.toFixed(1)}g
                </div>
              </div>
              <div className="p-2 rounded-2xl bg-yellow-50">
                <div className="text-[10px] font-semibold text-yellow-600">Carbs</div>
                <div className="text-xs font-extrabold text-yellow-700 mt-0.5">
                  {aiTotals.c.toFixed(1)}g
                </div>
              </div>
              <div className="p-2 rounded-2xl bg-orange-50">
                <div className="text-[10px] font-semibold text-orange-600">Fat</div>
                <div className="text-xs font-extrabold text-orange-700 mt-0.5">
                  {aiTotals.f.toFixed(1)}g
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {parsedItems.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  className="p-2.5 rounded-2xl bg-frost flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FoodBadge art={item.art} sizeClass="w-9 h-9" iconSize="text-lg" />
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-bold text-obsidian truncate">
                        {item.name}
                      </div>
                      <div className="text-[10.5px] font-semibold text-slate-500 tabular-nums">
                        {item.kcal} kcal
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 bg-white rounded-full p-0.5 shadow-xs shrink-0">
                    <button
                      onClick={() => adjustParsedGrams(idx, -10)}
                      className="w-6 h-6 rounded-full text-obsidian text-xs font-extrabold"
                    >
                      −
                    </button>
                    <span className="text-[11px] font-bold w-9 text-center text-obsidian tabular-nums">
                      {item.grams}g
                    </span>
                    <button
                      onClick={() => adjustParsedGrams(idx, 10)}
                      className="w-6 h-6 rounded-full text-obsidian text-xs font-extrabold"
                    >
                      +
                    </button>
                    <button
                      onClick={() => setParsedItems(prev => prev.filter((_, i) => i !== idx))}
                      className="w-6 h-6 rounded-full text-slate-400 hover:text-rose-500 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              disabled={loggingAi}
              onClick={async () => {
                setLoggingAi(true);
                try {
                  await onLogParsedMeal(
                    parsedItems,
                    parsedItems.map(i => i.name.split(',')[0]).join(' & '),
                    'AI QUICK'
                  );
                } finally {
                  setLoggingAi(false);
                }
              }}
              className="w-full py-3.5 rounded-full bg-cobalt disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition"
            >
              <Check className="w-4 h-4 stroke-[2.6]" />
              <span>{loggingAi ? 'Logging...' : `Log Meal (${Math.round(aiTotals.kcal)} kcal)`}</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // ============ CUSTOM MEAL BUILDER SCREEN ============
  return (
    <div className="p-4 pb-6 space-y-4 bg-frost min-h-full">
      <div className="flex items-center justify-between pt-0.5">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => onNavigate('add-meal')}
            aria-label="Back to Add Meal"
            className="w-9 h-9 rounded-full bg-white border border-slate-900/5 shadow-xs flex items-center justify-center text-obsidian active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.4]" />
          </button>
          <h2 className="text-[22px] font-extrabold tracking-tight text-obsidian leading-none">
            Custom Meal
          </h2>
        </div>
        <button
          onClick={() => onNavigate('dashboard')}
          aria-label="Close"
          className="w-9 h-9 rounded-full bg-white border border-slate-900/5 shadow-xs flex items-center justify-center text-obsidian active:scale-95 transition"
        >
          <X className="w-4 h-4 stroke-[2.4]" />
        </button>
      </div>

      <ModeBar />

      {/* Clean Empty Meal Builder Card */}
      <div className="segment-card p-4 space-y-3.5 ios-fade-up">
        <label className="block space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
            Meal Name
          </span>
          <input
            type="text"
            value={customMealName}
            onChange={e => setCustomMealName(e.target.value)}
            placeholder="e.g. Chicken Power Bowl"
            className="w-full px-3.5 py-2.5 rounded-2xl bg-frost text-[13.5px] font-bold text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30"
          />
        </label>

        {/* Live Totals Summary */}
        <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
          <div className="p-2 rounded-2xl bg-orange-50">
            <div className="text-[9.5px] font-semibold text-orange-600">kcal</div>
            <div className="text-xs font-extrabold text-orange-700 mt-0.5">
              {Math.round(customTotals.kcal)}
            </div>
          </div>
          <div className="p-2 rounded-2xl bg-emerald-50">
            <div className="text-[9.5px] font-semibold text-emerald-600">Protein</div>
            <div className="text-xs font-extrabold text-emerald-700 mt-0.5">
              {customTotals.p.toFixed(1)}g
            </div>
          </div>
          <div className="p-2 rounded-2xl bg-yellow-50">
            <div className="text-[9.5px] font-semibold text-yellow-600">Carbs</div>
            <div className="text-xs font-extrabold text-yellow-700 mt-0.5">
              {customTotals.c.toFixed(1)}g
            </div>
          </div>
          <div className="p-2 rounded-2xl bg-orange-50">
            <div className="text-[9.5px] font-semibold text-orange-600">Fat</div>
            <div className="text-xs font-extrabold text-orange-700 mt-0.5">
              {customTotals.f.toFixed(1)}g
            </div>
          </div>
        </div>

        {/* Ingredients List */}
        {customMealItems.length === 0 ? (
          <div className="py-6 px-4 rounded-2xl bg-frost border border-dashed border-slate-200 text-center space-y-1">
            <div className="text-xs font-bold text-obsidian">No ingredients yet</div>
            <p className="text-[11px] text-slate-400">
              Tap Add Ingredient below to build your meal.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {customMealItems.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="p-2.5 rounded-2xl bg-frost flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FoodBadge art={item.art} sizeClass="w-8 h-8" iconSize="text-base" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-obsidian truncate">
                      {item.name.split(',')[0]}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500 tabular-nums">
                      {item.kcal} kcal
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 bg-white rounded-full p-0.5 shadow-xs shrink-0">
                  <button
                    onClick={() => adjustCustomIngredientGrams(idx, -10)}
                    className="w-6 h-6 rounded-full text-obsidian text-xs font-bold"
                  >
                    −
                  </button>
                  <span className="text-[11px] font-bold text-obsidian tabular-nums w-9 text-center">
                    {item.grams}g
                  </span>
                  <button
                    onClick={() => adjustCustomIngredientGrams(idx, 10)}
                    className="w-6 h-6 rounded-full text-obsidian text-xs font-bold"
                  >
                    +
                  </button>
                  <button
                    onClick={() => setCustomMealItems(prev => prev.filter((_, i) => i !== idx))}
                    className="w-6 h-6 rounded-full text-slate-400 hover:text-rose-500 flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <button
          onClick={() => setShowIngredientPicker(v => !v)}
          className="liquid-glass-btn w-full py-2.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>{showIngredientPicker ? 'Close Ingredient Picker' : 'Add Ingredient'}</span>
        </button>

        {showIngredientPicker && (
          <div className="space-y-2 p-2.5 rounded-2xl bg-frost">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ingredientQuery}
                onChange={e => setIngredientQuery(e.target.value)}
                placeholder="Search ingredients..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-white text-xs font-semibold text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/25"
              />
            </div>
            <div className="max-h-44 overflow-y-auto phone-scroll space-y-1.5">
              {filteredFoods.length === 0 ? (
                <div className="text-center text-[11px] text-slate-400 py-3">
                  No matching foods found
                </div>
              ) : (
                filteredFoods.map(f => (
                  <button
                    key={f.id}
                    onClick={() => addIngredientFromDb(f)}
                    className="w-full p-2.5 rounded-xl bg-white shadow-xs flex items-center justify-between text-left text-xs active:scale-[0.99] transition"
                  >
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      <FoodBadge art={f.art} sizeClass="w-7 h-7" iconSize="text-sm" />
                      <span className="font-semibold text-obsidian truncate">{f.name}</span>
                    </div>
                    <span className="text-[11px] font-bold text-cobalt shrink-0 tabular-nums">
                      {f.kcal} kcal
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <button
          disabled={customMealItems.length === 0 || savingCustom}
          onClick={async () => {
            setSavingCustom(true);
            try {
              await onSaveAndLogCustomMeal(
                customMealName.trim() || 'Custom Meal',
                customMealItems
              );
            } finally {
              setSavingCustom(false);
            }
          }}
          className="w-full py-3.5 rounded-full bg-cobalt disabled:opacity-45 text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition"
        >
          <Check className="w-4 h-4 stroke-[2.6]" />
          <span>
            {savingCustom
              ? 'Saving...'
              : customMealItems.length > 0
                ? `Save & Log (${Math.round(customTotals.kcal)} kcal)`
                : 'Add Ingredients to Save'}
          </span>
        </button>
      </div>

      {/* Saved Recipes (only if user has created any) */}
      {savedMeals.length > 0 && (
        <div className="space-y-2 ios-fade-up">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
            Saved Recipes
          </h3>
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
    </div>
  );
}
