import { ChevronLeft, Heart, Plus, Search, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { kryoApi } from '../api/client';
import type { FoodItem } from '../types';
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

interface SearchScreenProps {
  autoFocusSearch?: boolean;
  onAutoFocusHandled?: () => void;
  onLogFood: (food: FoodItem, ratio: number) => void;
  onToast: (msg: string) => void;
}

const TABS = [
  { id: 'Recent', label: 'Recent', apiTab: 'Recent' },
  { id: 'Foods', label: 'Foods', apiTab: 'Verified DB' },
  { id: 'Custom', label: 'Saved', apiTab: 'Custom' }
] as const;

export function SearchScreen({
  autoFocusSearch,
  onAutoFocusHandled,
  onLogFood,
  onToast
}: SearchScreenProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('Foods');
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [detailUnitMode, setDetailUnitMode] = useState<'serving' | '100g'>('serving');
  const [servingMult, setServingMult] = useState<number>(1);
  const [customGrams, setCustomGrams] = useState<string>('');
  const [foodPhotoUrl, setFoodPhotoUrl] = useState<string | null>(null);
  const [showNewPage, setShowNewPage] = useState(false);

  // Best-effort real food photo lookup via TheMealDB when opening Food Details
  useEffect(() => {
    setFoodPhotoUrl(null);
    if (!selectedFood) return;
    const parenMatch = selectedFood.name.match(/\(([^)]+)\)/);
    const rawName = (parenMatch ? parenMatch[1] : selectedFood.name)
      .split(',')[0]
      .replace(/[^a-zA-Z\s]/g, ' ')
      .trim();
    const keywords = rawName.split(/\s+/).filter(w => w.length >= 3);
    const queryTerm = keywords[keywords.length - 1] || keywords[0];
    if (!queryTerm) return;

    let cancelled = false;
    fetch(`https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(queryTerm)}`)
      .then(r => (r.ok ? r.json() : null))
      .then((data: { meals?: Array<{ strMealThumb?: string }> | null } | null) => {
        if (cancelled) return;
        const thumb = data?.meals?.[0]?.strMealThumb;
        if (thumb) setFoodPhotoUrl(thumb);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedFood]);
  const [savingFood, setSavingFood] = useState(false);
  const [savedFoods, setSavedFoods] = useState<FoodItem[]>(() => readSavedFoods());
  const [aiDesc, setAiDesc] = useState('');
  const [aiFilling, setAiFilling] = useState(false);
  const [newFood, setNewFood] = useState({
    name: '',
    brand: '',
    servingGrams: '100',
    kcal: '',
    p: '',
    c: '',
    f: ''
  });

  const apiTab = TABS.find(t => t.id === tab)?.apiTab || 'Recent';

  const loadFoods = (q: string, t: string) => {
    setLoading(true);
    return kryoApi
      .searchFoods(q, t)
      .then(res => {
        setFoods(res.items);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!autoFocusSearch) return;
    const t = window.setTimeout(() => {
      searchInputRef.current?.focus();
      onAutoFocusHandled?.();
    }, 60);
    return () => window.clearTimeout(t);
  }, [autoFocusSearch, onAutoFocusHandled]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFoods(query, apiTab);
    }, 120);
    return () => clearTimeout(timer);
  }, [query, apiTab]);

  const isSavedFood = (food: FoodItem) =>
    savedFoods.some(f => f.id === food.id || f.name.toLowerCase() === food.name.toLowerCase());

  const toggleSaveFood = (food: FoodItem) => {
    setSavedFoods(prev => {
      const exists = prev.some(
        f => f.id === food.id || f.name.toLowerCase() === food.name.toLowerCase()
      );
      const next = exists
        ? prev.filter(f => f.id !== food.id && f.name.toLowerCase() !== food.name.toLowerCase())
        : [food, ...prev].slice(0, 60);
      writeSavedFoods(next);
      onToast(exists ? 'Removed from Saved' : 'Saved to Favorites');
      return next;
    });
  };

  const handleAiFillCustom = async () => {
    if (!aiDesc.trim() || aiFilling) return;
    setAiFilling(true);
    try {
      const res = await kryoApi.parseNaturalLog(aiDesc.trim());
      if (res.items && res.items.length > 0) {
        const totals = res.items.reduce(
          (acc, it) => ({
            grams: acc.grams + it.grams,
            kcal: acc.kcal + it.kcal,
            p: acc.p + it.p,
            c: acc.c + it.c,
            f: acc.f + it.f
          }),
          { grams: 0, kcal: 0, p: 0, c: 0, f: 0 }
        );
        const title =
          res.items.length === 1
            ? res.items[0].name
            : res.items.map(i => i.name.split(',')[0]).join(' + ');
        setNewFood({
          name: title.slice(0, 80),
          brand: 'Custom',
          servingGrams: String(Math.max(10, Math.round(totals.grams))),
          kcal: String(Math.round(totals.kcal)),
          p: String(Math.round(totals.p * 10) / 10),
          c: String(Math.round(totals.c * 10) / 10),
          f: String(Math.round(totals.f * 10) / 10)
        });
        onToast('Filled with AI — review and Save');
      } else {
        onToast('Could not parse food description');
      }
    } catch {
      onToast('AI fill failed — enter values manually');
    } finally {
      setAiFilling(false);
    }
  };

  const handleCreateFood = async () => {
    if (!newFood.name.trim() || !newFood.kcal) {
      onToast('Enter at least name and calories');
      return;
    }
    setSavingFood(true);
    try {
      await kryoApi.createFood({
        name: newFood.name.trim(),
        brand: newFood.brand.trim() || 'Custom',
        servingGrams: Number(newFood.servingGrams) || 100,
        kcal: Number(newFood.kcal) || 0,
        p: Number(newFood.p) || 0,
        c: Number(newFood.c) || 0,
        f: Number(newFood.f) || 0
      });
      setNewFood({ name: '', brand: '', servingGrams: '100', kcal: '', p: '', c: '', f: '' });
      setShowNewPage(false);
      setTab('Custom');
      await loadFoods(query, 'Custom');
      onToast('Added custom food');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create food');
    } finally {
      setSavingFood(false);
    }
  };

  // Full-screen animated page for adding a new custom food
  if (showNewPage) {
    return (
      <div className="edit-page-enter p-4 pb-6 space-y-4 bg-frost min-h-full">
        <div className="flex items-center justify-between pt-0.5">
          <button
            onClick={() => setShowNewPage(false)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-slate-900/8 shadow-xs text-xs font-bold text-obsidian active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <h2 className="text-[17px] font-extrabold text-obsidian">New Custom Food</h2>
          <button
            disabled={savingFood}
            onClick={handleCreateFood}
            className="px-4 py-1.5 rounded-full bg-cobalt text-white text-xs font-bold shadow-xs active:scale-95 transition disabled:opacity-60"
          >
            {savingFood ? 'Saving...' : 'Save'}
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Details
          </div>
          {/* AI Auto-Fill Helper */}
        <div className="segment-card p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-obsidian">
            <Sparkles className="w-3.5 h-3.5 text-violet-500" />
            <span>Describe with AI (optional)</span>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={aiDesc}
              onChange={e => setAiDesc(e.target.value)}
              placeholder="e.g. homemade chicken wrap with yogurt"
              className="flex-1 px-3 py-2 rounded-xl bg-frost text-xs font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/25"
            />
            <button
              type="button"
              disabled={aiFilling || !aiDesc.trim()}
              onClick={handleAiFillCustom}
              className="px-3.5 py-2 rounded-xl bg-violet-600 text-white text-xs font-bold disabled:opacity-45 shrink-0 active:scale-95 transition"
            >
              {aiFilling ? '...' : 'AI Fill'}
            </button>
          </div>
        </div>

        <div className="segment-card p-4 space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-400 px-1">Food Name</span>
              <input
                type="text"
                placeholder="e.g. Turkey Avocado Wrap"
                value={newFood.name}
                onChange={e => setNewFood({ ...newFood, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-frost font-semibold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-400 px-1">Brand (optional)</span>
                <input
                  type="text"
                  placeholder="Homemade"
                  value={newFood.brand}
                  onChange={e => setNewFood({ ...newFood, brand: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-frost font-medium text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-400 px-1">Serving (g)</span>
                <input
                  type="number"
                  value={newFood.servingGrams}
                  onChange={e => setNewFood({ ...newFood, servingGrams: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-frost font-bold tabular-nums text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Nutrition per Serving
          </div>
          <div className="segment-card p-4 grid grid-cols-2 gap-2.5 text-xs tabular-nums">
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-orange-600 px-1">Calories (kcal)</span>
              <input
                type="number"
                placeholder="350"
                value={newFood.kcal}
                onChange={e => setNewFood({ ...newFood, kcal: e.target.value })}
                className="w-full px-3 py-2.5 rounded-2xl bg-orange-50 font-extrabold text-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-300"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-emerald-600 px-1">Protein (g)</span>
              <input
                type="number"
                placeholder="28"
                value={newFood.p}
                onChange={e => setNewFood({ ...newFood, p: e.target.value })}
                className="w-full px-3 py-2.5 rounded-2xl bg-emerald-50 font-extrabold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-300"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-yellow-600 px-1">Carbs (g)</span>
              <input
                type="number"
                placeholder="34"
                value={newFood.c}
                onChange={e => setNewFood({ ...newFood, c: e.target.value })}
                className="w-full px-3 py-2.5 rounded-2xl bg-yellow-50 font-extrabold text-yellow-700 focus:outline-none focus:ring-2 focus:ring-yellow-300"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-orange-600 px-1">Fat (g)</span>
              <input
                type="number"
                placeholder="10"
                value={newFood.f}
                onChange={e => setNewFood({ ...newFood, f: e.target.value })}
                className="w-full px-3 py-2.5 rounded-2xl bg-orange-50 font-extrabold text-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-300"
              />
            </label>
          </div>
        </div>

        <button
          disabled={savingFood}
          onClick={handleCreateFood}
          className="w-full py-3.5 rounded-full bg-cobalt text-white text-sm font-bold active:scale-95 transition shadow-sm disabled:opacity-60"
        >
          {savingFood ? 'Saving...' : 'Save Custom Food'}
        </button>
      </div>
    );
  }

  const baseGrams = selectedFood?.servingGrams || 100;
  const parsedCustomGrams = Number(customGrams.trim());
  const hasCustomGrams =
    customGrams.trim() !== '' && Number.isFinite(parsedCustomGrams) && parsedCustomGrams > 0;
  const detailRatio = selectedFood
    ? hasCustomGrams
      ? parsedCustomGrams / baseGrams
      : detailUnitMode === '100g'
        ? (100 / baseGrams) * servingMult
        : servingMult
    : 1;
  const detailGrams = Math.round(baseGrams * detailRatio);
  const detailLabel = selectedFood
    ? hasCustomGrams
      ? `${detailGrams}g`
      : servingMult === 1 && detailUnitMode === 'serving'
        ? selectedFood.serving
        : `${servingMult}x (${detailGrams}g)`
    : '100g';

  return (
    <div className="p-4 pb-6 space-y-4 bg-frost min-h-full relative">
      {/* Header & Search */}
      <div className="space-y-3 pt-0.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[24px] font-extrabold tracking-tight text-obsidian leading-tight">
            Search
          </h2>
          <button
            onClick={() => setShowNewPage(true)}
            className="liquid-glass-btn px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>New</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            ref={searchInputRef}
            type="text"
            autoFocus={Boolean(autoFocusSearch)}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search chicken, avocado, oats..."
            className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white shadow-xs text-[13px] font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/25"
          />
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-white shadow-xs">
          {TABS.map(item => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`py-2 rounded-full text-xs font-bold transition ${
                tab === item.id
                  ? 'bg-cobalt text-white shadow-xs'
                  : 'text-slate-500 hover:text-obsidian'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Saved Favorites inside Custom tab */}
      {tab === 'Custom' && savedFoods.length > 0 && (
        <div className="space-y-2 ios-fade-up">
          <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Saved Favorites
          </div>
          <div className="space-y-2">
            {savedFoods.map(food => (
              <div
                key={`fav_${food.id}`}
                className="segment-card p-3 flex items-center justify-between gap-2.5"
              >
                <button
                  onClick={() => {
                    setSelectedFood(food);
                    setDetailUnitMode('serving');
                    setServingMult(1);
                    setCustomGrams('');
                  }}
                  className="flex items-center gap-3 text-left flex-1 min-w-0"
                >
                  <FoodBadge art={food.art} name={food.name} sizeClass="w-10 h-10" iconSize="text-xl" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold text-obsidian truncate">{food.name}</div>
                    <div className="text-[10.5px] font-medium text-slate-400 tabular-nums">
                      {food.kcal} kcal · {food.p}g P
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleSaveFood(food)}
                    aria-label="Remove favorite"
                    className="w-8 h-8 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center active:scale-90 transition"
                  >
                    <Heart className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <button
                    onClick={() => onLogFood(food, 1)}
                    className="w-8 h-8 rounded-full bg-cobalt text-white flex items-center justify-center active:scale-90 transition shadow-xs"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Food List */}
      <div className="space-y-2.5 ios-fade-up">
        {loading && foods.length === 0 ? (
          <div className="segment-card p-5 text-center text-xs text-slate-400">
            Searching foods...
          </div>
        ) : foods.length === 0 ? (
          <div className="segment-card p-5 text-center text-xs text-slate-500">
            No matching foods in {tab}.
          </div>
        ) : (
          foods.map(food => (
            <div
              key={food.id}
              className="segment-card p-3 flex items-center justify-between gap-2.5 active:scale-[0.99] transition"
            >
              <button
                onClick={() => {
                  setSelectedFood(food);
                  setDetailUnitMode('serving');
                  setServingMult(1);
                  setCustomGrams('');
                }}
                className="flex items-center gap-3 text-left flex-1 min-w-0"
              >
                <FoodBadge art={food.art} name={food.name} sizeClass="w-11 h-11" iconSize="text-xl" />
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="text-[13px] font-bold text-obsidian truncate block">
                    {food.name}
                  </span>
                  <div className="flex items-center gap-1.5 text-[10px] tabular-nums flex-wrap">
                    <span className="text-slate-400 font-medium">{food.serving}</span>
                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-600 font-semibold leading-none">
                      {food.p}g P
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-yellow-50 text-yellow-600 font-semibold leading-none">
                      {food.c}g C
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-600 font-semibold leading-none">
                      {food.f}g F
                    </span>
                  </div>
                </div>
              </button>
              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right tabular-nums">
                  <div className="text-sm font-extrabold text-obsidian">{food.kcal}</div>
                  <div className="text-[10px] text-slate-400">kcal</div>
                </div>
                <button
                  onClick={() => onLogFood(food, 1)}
                  className="w-8 h-8 rounded-full bg-cobalt text-white hover:bg-cobalt-deep flex items-center justify-center active:scale-90 transition shadow-xs"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Clean Floating Food Details Sheet (Portaled to body so it ALWAYS centers on screen) */}
      {selectedFood &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-obsidian/45 backdrop-blur-[3px] p-0 md:p-4"
            onClick={() => setSelectedFood(null)}
          >
            <div
              onClick={e => e.stopPropagation()}
              className="sheet-slide-up w-full max-w-[412px] bg-white rounded-t-[30px] md:rounded-[30px] overflow-hidden shadow-2xl"
            >
              {foodPhotoUrl && (
                <div className="relative h-36 w-full bg-slate-100">
                  <img
                    src={foodPhotoUrl}
                    alt={selectedFood.name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent" />
                </div>
              )}

              <div className="p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4">
              <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto md:hidden" />

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FoodBadge
                    art={selectedFood.art}
                    name={selectedFood.name}
                    sizeClass="w-14 h-14"
                    iconSize="text-3xl"
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-cobalt truncate">
                      {selectedFood.brand === 'AI QUICK' ? 'Logged Meal' : selectedFood.brand}
                    </div>
                    <h3 className="text-[17px] font-extrabold text-obsidian leading-snug">
                      {selectedFood.name}
                    </h3>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleSaveFood(selectedFood)}
                    aria-label={isSavedFood(selectedFood) ? 'Unsave food' : 'Save food'}
                    className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-90 transition ${
                      isSavedFood(selectedFood)
                        ? 'bg-rose-50 text-rose-500'
                        : 'bg-frost text-slate-400'
                    }`}
                  >
                    <Heart
                      className={`w-4 h-4 ${isSavedFood(selectedFood) ? 'fill-current' : ''}`}
                    />
                  </button>
                  <button
                    onClick={() => setSelectedFood(null)}
                    aria-label="Close food details"
                    className="w-8 h-8 rounded-full bg-frost text-slate-500 flex items-center justify-center active:scale-95 transition"
                  >
                    <span className="text-base leading-none font-bold">×</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-frost text-xs">
                <button
                  onClick={() => {
                    setDetailUnitMode('serving');
                    setCustomGrams('');
                  }}
                  className={`py-2 rounded-full font-bold transition ${
                    detailUnitMode === 'serving' && !hasCustomGrams
                      ? 'bg-white text-obsidian shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  Serving ({selectedFood.serving})
                </button>
                <button
                  onClick={() => {
                    setDetailUnitMode('100g');
                    setCustomGrams('');
                  }}
                  className={`py-2 rounded-full font-bold transition ${
                    detailUnitMode === '100g' && !hasCustomGrams
                      ? 'bg-white text-obsidian shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  Per 100g
                </button>
              </div>

              {/* Multiplier Pills & Custom Grams */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  {[0.5, 1, 1.5, 2, 3].map(m => (
                    <button
                      key={m}
                      onClick={() => {
                        setServingMult(m);
                        setCustomGrams('');
                      }}
                      className={`flex-1 py-1.5 rounded-full text-xs font-bold tabular-nums transition ${
                        !hasCustomGrams && servingMult === m
                          ? 'bg-cobalt text-white shadow-xs'
                          : 'bg-frost text-slate-600'
                      }`}
                    >
                      {m}x
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customGrams}
                    onChange={e => setCustomGrams(e.target.value)}
                    placeholder={`Custom grams (default ${detailGrams}g)`}
                    className="flex-1 px-3.5 py-2 rounded-full bg-frost text-xs font-semibold text-obsidian placeholder-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-cobalt/25"
                  />
                  {hasCustomGrams && (
                    <button
                      onClick={() => setCustomGrams('')}
                      className="px-3 py-2 rounded-full bg-frost text-[11px] font-bold text-slate-500"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                <div className="p-2.5 rounded-2xl bg-orange-50">
                  <div className="text-[10px] font-semibold text-orange-600">kcal</div>
                  <div className="font-extrabold text-[15px] text-orange-700 mt-0.5">
                    {Math.round(selectedFood.kcal * detailRatio)}
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl bg-emerald-50">
                  <div className="text-[10px] font-semibold text-emerald-600">Protein</div>
                  <div className="font-extrabold text-[15px] text-emerald-700 mt-0.5">
                    {(selectedFood.p * detailRatio).toFixed(1)}g
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl bg-yellow-50">
                  <div className="text-[10px] font-semibold text-yellow-600">Carbs</div>
                  <div className="font-extrabold text-[15px] text-yellow-700 mt-0.5">
                    {(selectedFood.c * detailRatio).toFixed(1)}g
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl bg-orange-50">
                  <div className="text-[10px] font-semibold text-orange-600">Fat</div>
                  <div className="font-extrabold text-[15px] text-orange-700 mt-0.5">
                    {(selectedFood.f * detailRatio).toFixed(1)}g
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  onLogFood(selectedFood, detailRatio);
                  setSelectedFood(null);
                }}
                className="w-full py-3.5 rounded-full bg-cobalt text-white text-sm font-bold active:scale-[0.98] transition shadow-md"
              >
                Log {detailLabel}
              </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
