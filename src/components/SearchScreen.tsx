import { Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { kryoApi } from '../api/client';
import type { FoodItem } from '../types';
import { FoodBadge } from './FoodBadge';

interface SearchScreenProps {
  onLogFood: (food: FoodItem, ratio: number) => void;
  onToast: (msg: string) => void;
}

const TABS = ['Recent', 'Verified DB', 'Custom'] as const;

export function SearchScreen({ onLogFood, onToast }: SearchScreenProps) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number]>('Recent');
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [verifiedLabel, setVerifiedLabel] = useState('Verified');
  const [loading, setLoading] = useState(false);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [detailUnitMode, setDetailUnitMode] = useState<'serving' | '100g'>('serving');
  const [showNewForm, setShowNewForm] = useState(false);
  const [newFood, setNewFood] = useState({
    name: '',
    brand: '',
    servingGrams: '100',
    kcal: '',
    p: '',
    c: '',
    f: ''
  });

  const loadFoods = (q: string, t: string) => {
    setLoading(true);
    return kryoApi
      .searchFoods(q, t)
      .then(res => {
        setFoods(res.items);
        setVerifiedLabel(res.totalVerifiedLabel);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFoods(query, tab);
    }, 120);
    return () => clearTimeout(timer);
  }, [query, tab]);

  const handleCreateFood = async () => {
    if (!newFood.name.trim() || !newFood.kcal) {
      onToast('Enter at least name and calories');
      return;
    }
    try {
      await kryoApi.createFood({
        name: newFood.name.trim(),
        brand: newFood.brand.trim() || 'Custom Entry',
        servingGrams: Number(newFood.servingGrams) || 100,
        kcal: Number(newFood.kcal) || 0,
        p: Number(newFood.p) || 0,
        c: Number(newFood.c) || 0,
        f: Number(newFood.f) || 0
      });
      setNewFood({ name: '', brand: '', servingGrams: '100', kcal: '', p: '', c: '', f: '' });
      setShowNewForm(false);
      setTab('Custom');
      await loadFoods(query, 'Custom');
      onToast('Added custom food');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create food');
    }
  };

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
          <div>
            <h2 className="text-[24px] font-extrabold tracking-tight text-obsidian leading-tight">
              Search
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-cobalt-tint text-cobalt tabular-nums">
              {verifiedLabel}
            </span>
            <button
              onClick={() => setShowNewForm(v => !v)}
              className="px-3 py-1 rounded-full bg-obsidian text-white text-[11px] font-bold flex items-center gap-1 active:scale-95 transition"
            >
              <Plus className="w-3 h-3" />
              <span>{showNewForm ? 'Close' : 'New'}</span>
            </button>
          </div>
        </div>

        {showNewForm && (
          <div className="ios-fade-up segment-card p-4 space-y-2.5">
            <div className="text-sm font-bold text-obsidian">Add Custom Food</div>
            <input
              type="text"
              placeholder="Food name (e.g. Turkey Wrap)"
              value={newFood.name}
              onChange={e => setNewFood({ ...newFood, name: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-frost text-xs font-medium text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Brand (optional)"
                value={newFood.brand}
                onChange={e => setNewFood({ ...newFood, brand: e.target.value })}
                className="px-3.5 py-2.5 rounded-2xl bg-frost text-xs text-obsidian focus:outline-none"
              />
              <input
                type="number"
                placeholder="Serving (g)"
                value={newFood.servingGrams}
                onChange={e => setNewFood({ ...newFood, servingGrams: e.target.value })}
                className="px-3.5 py-2.5 rounded-2xl bg-frost text-xs tabular-nums text-obsidian focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <input
                type="number"
                placeholder="kcal"
                value={newFood.kcal}
                onChange={e => setNewFood({ ...newFood, kcal: e.target.value })}
                className="px-2 py-2.5 rounded-2xl bg-frost text-xs tabular-nums text-obsidian text-center focus:outline-none"
              />
              <input
                type="number"
                placeholder="Prot (g)"
                value={newFood.p}
                onChange={e => setNewFood({ ...newFood, p: e.target.value })}
                className="px-2 py-2.5 rounded-2xl bg-emerald-50 text-xs tabular-nums text-emerald-700 font-semibold text-center focus:outline-none"
              />
              <input
                type="number"
                placeholder="Carb (g)"
                value={newFood.c}
                onChange={e => setNewFood({ ...newFood, c: e.target.value })}
                className="px-2 py-2.5 rounded-2xl bg-yellow-50 text-xs tabular-nums text-yellow-700 font-semibold text-center focus:outline-none"
              />
              <input
                type="number"
                placeholder="Fat (g)"
                value={newFood.f}
                onChange={e => setNewFood({ ...newFood, f: e.target.value })}
                className="px-2 py-2.5 rounded-2xl bg-orange-50 text-xs tabular-nums text-orange-700 font-semibold text-center focus:outline-none"
              />
            </div>
            <button
              onClick={handleCreateFood}
              className="w-full py-2.5 rounded-full bg-cobalt text-white text-xs font-bold hover:bg-cobalt-deep active:scale-95 transition"
            >
              Save Food
            </button>
          </div>
        )}

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search chicken, avocado, oats..."
            className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white shadow-xs text-[13px] font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/25"
          />
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-white shadow-xs">
          {TABS.map(item => (
            <button
              key={item}
              onClick={() => setTab(item)}
              className={`py-2 rounded-xl text-xs font-bold transition ${
                tab === item
                  ? 'bg-cobalt text-white shadow-xs'
                  : 'text-slate-500 hover:text-obsidian'
              }`}
            >
              {item}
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
                <FoodBadge art={food.art} sizeClass="w-11 h-11" iconSize="text-xl" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13px] font-bold text-obsidian truncate">
                      {food.name}
                    </span>
                    {food.verified && (
                      <i className="ph-duotone ph-seal-check text-cobalt text-sm shrink-0" />
                    )}
                  </div>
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

          <div className="grid grid-cols-3 gap-2 text-xs text-white/85 tabular-nums text-center">
            <div>
              Fiber: <strong className="text-white">{(selectedFood.fiber * detailRatio).toFixed(1)}g</strong>
            </div>
            <div>
              Potassium:{' '}
              <strong className="text-white">
                {Math.round(selectedFood.potassium * detailRatio)}mg
              </strong>
            </div>
            <div>
              Iron: <strong className="text-white">{(selectedFood.iron * detailRatio).toFixed(1)}mg</strong>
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
