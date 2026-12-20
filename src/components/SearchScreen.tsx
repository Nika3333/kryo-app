import { ChevronLeft, Plus, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { kryoApi } from '../api/client';
import type { FoodItem } from '../types';
import { FoodBadge } from './FoodBadge';

interface SearchScreenProps {
  autoFocusSearch?: boolean;
  onAutoFocusHandled?: () => void;
  onLogFood: (food: FoodItem, ratio: number) => void;
  onToast: (msg: string) => void;
}

const TABS = [
  { id: 'Recent', label: 'Recent', apiTab: 'Recent' },
  { id: 'Foods', label: 'Foods', apiTab: 'Verified DB' },
  { id: 'Custom', label: 'Custom', apiTab: 'Custom' }
] as const;

export function SearchScreen({
  autoFocusSearch,
  onAutoFocusHandled,
  onLogFood,
  onToast
}: SearchScreenProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('Recent');
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [detailUnitMode, setDetailUnitMode] = useState<'serving' | '100g'>('serving');
  const [showNewPage, setShowNewPage] = useState(false);
  const [savingFood, setSavingFood] = useState(false);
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

  const detailRatio =
    selectedFood && detailUnitMode === '100g'
      ? 100 / (selectedFood.servingGrams || 100)
      : 1;
  const detailLabel = selectedFood
    ? detailUnitMode === '100g'
      ? '100g'
      : selectedFood.serving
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

      {/* Expandable Inspector Drawer */}
      {selectedFood && (
        <div className="ios-fade-up hero-obsidian-card p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white/20 text-white flex items-center justify-center shrink-0">
                <i className={`ph-duotone ${selectedFood.art} text-2xl`} />
              </div>
              <div>
                <span className="text-[11px] font-semibold text-white/75">
                  {selectedFood.brand}
                </span>
                <h3 className="text-sm font-extrabold text-white">{selectedFood.name}</h3>
              </div>
            </div>
            <button
              onClick={() => setSelectedFood(null)}
              className="text-xs font-semibold text-white/75 hover:text-white px-2 py-1"
            >
              Close
            </button>
          </div>

          <div className="flex bg-white/15 p-1 rounded-full text-xs">
            <button
              onClick={() => setDetailUnitMode('serving')}
              className={`flex-1 py-1.5 rounded-full font-bold transition ${
                detailUnitMode === 'serving' ? 'bg-white text-cobalt' : 'text-white/80'
              }`}
            >
              Serving ({selectedFood.serving})
            </button>
            <button
              onClick={() => setDetailUnitMode('100g')}
              className={`flex-1 py-1.5 rounded-full font-bold transition ${
                detailUnitMode === '100g' ? 'bg-white text-cobalt' : 'text-white/80'
              }`}
            >
              Per 100g
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center tabular-nums text-xs bg-white/15 p-3 rounded-2xl">
            <div>
              <div className="text-[10px] text-white/70">Calories</div>
              <div className="font-extrabold text-sm">
                {Math.round(selectedFood.kcal * detailRatio)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-white/70">Protein</div>
              <div className="font-extrabold text-sm">
                {(selectedFood.p * detailRatio).toFixed(1)}g
              </div>
            </div>
            <div>
              <div className="text-[10px] text-white/70">Carbs</div>
              <div className="font-extrabold text-sm">
                {(selectedFood.c * detailRatio).toFixed(1)}g
              </div>
            </div>
            <div>
              <div className="text-[10px] text-white/70">Fat</div>
              <div className="font-extrabold text-sm">
                {(selectedFood.f * detailRatio).toFixed(1)}g
              </div>
            </div>
          </div>

          <button
            onClick={() => {
              onLogFood(selectedFood, detailRatio);
              setSelectedFood(null);
            }}
            className="w-full py-3 rounded-full bg-white text-cobalt text-xs font-extrabold active:scale-95 transition shadow-sm"
          >
            Log {detailLabel}
          </button>
        </div>
      )}
    </div>
  );
}
