import { Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { kryoApi } from '../api/client';
import type { FoodItem } from '../types';
import { FoodBadge } from './FoodBadge';

interface SearchScreenProps {
  onLogFood: (food: FoodItem, ratio: number) => void;
}

const TABS = ['Recent', 'Verified DB', 'Custom'] as const;

export function SearchScreen({ onLogFood }: SearchScreenProps) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number]>('Recent');
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [detailUnitMode, setDetailUnitMode] = useState<'serving' | '100g'>('serving');

  useEffect(() => {
    let active = true;
    setLoading(true);
    const timer = setTimeout(() => {
      kryoApi
        .searchFoods(query, tab)
        .then(res => {
          if (active) setFoods(res.items);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, tab]);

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
    <div className="p-4 pb-8 space-y-4 bg-frost min-h-full relative">
      {/* ZONE A: SEARCH & 3-SEGMENT FILTER */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold tracking-tight text-obsidian">Search</h2>
          <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-cobalt-tint text-cobalt">
            4.2M+ VERIFIED
          </span>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search chicken, avocado, oats..."
            className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white border-[1.5px] border-slate-200 text-xs font-semibold text-obsidian placeholder-slate-400 focus:outline-none focus:border-cobalt"
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-white border-[1.5px] border-slate-200">
          {TABS.map(item => (
            <button
              key={item}
              onClick={() => setTab(item)}
              className={`py-2 rounded-xl text-xs font-bold transition ${
                tab === item
                  ? 'bg-obsidian text-white'
                  : 'text-slate-500 hover:text-obsidian'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {/* ZONE B: SEGMENTED FOOD CARDS */}
      <div className="space-y-2.5">
        {loading && foods.length === 0 ? (
          <div className="segment-card p-5 text-center text-xs font-mono text-slate-400">
            Searching database...
          </div>
        ) : foods.length === 0 ? (
          <div className="segment-card p-5 text-center text-xs text-slate-500">
            No matching foods in {tab}. Try another query or switch tabs.
          </div>
        ) : (
          foods.map(food => (
            <div
              key={food.id}
              className="segment-card p-3 hover:border-cobalt transition flex items-center justify-between gap-2.5"
            >
              <button
                onClick={() => {
                  setSelectedFood(food);
                  setDetailUnitMode('serving');
                }}
                className="flex items-center gap-2.5 text-left flex-1 min-w-0"
              >
                <FoodBadge art={food.art} sizeClass="w-11 h-11" iconSize="text-xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-obsidian truncate">{food.name}</span>
                    {food.verified && (
                      <i className="ph-duotone ph-seal-check text-cobalt text-sm shrink-0" />
                    )}
                  </div>
                  <div className="flex items-center gap-1 mt-1.5 text-[10px] font-mono flex-wrap">
                    <span className="px-1.5 py-0.5 rounded bg-frost text-slate-600 font-semibold">
                      {food.serving}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-cobalt-soft text-cobalt font-bold">
                      P {food.p}g
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-frost text-obsidian font-semibold">
                      C {food.c}g
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-frost text-slate-600 font-semibold">
                      F {food.f}g
                    </span>
                  </div>
                </div>
              </button>
              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right font-mono">
                  <div className="text-sm font-extrabold text-obsidian">{food.kcal}</div>
                  <div className="text-[10px] text-slate-400">kcal</div>
                </div>
                <button
                  onClick={() => onLogFood(food, 1)}
                  className="w-9 h-9 rounded-xl bg-cobalt text-white hover:bg-cobalt-deep flex items-center justify-center transition shadow-2xs"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ZONE C: EXPANDABLE MICRONUTRIENT & 100G/SERVING INSPECTOR DRAWER */}
      {selectedFood && (
        <div className="hero-obsidian-card p-4 space-y-3 shadow-xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <FoodBadge art={selectedFood.art} sizeClass="w-11 h-11" iconSize="text-xl" />
              <div>
                <span className="text-[10px] font-mono uppercase text-cobalt-ice font-bold">
                  {selectedFood.brand}
                </span>
                <h3 className="text-sm font-extrabold mt-0.5 text-white">{selectedFood.name}</h3>
              </div>
            </div>
            <button
              onClick={() => setSelectedFood(null)}
              className="text-[11px] font-mono text-slate-400 hover:text-white px-2 py-1"
            >
              CLOSE
            </button>
          </div>

          <div className="flex items-center justify-between bg-white/10 p-1 rounded-xl text-[11px] font-mono">
            <button
              onClick={() => setDetailUnitMode('serving')}
              className={`flex-1 py-1.5 rounded-lg font-bold transition ${
                detailUnitMode === 'serving' ? 'bg-cobalt text-white' : 'text-slate-300'
              }`}
            >
              Serving ({selectedFood.serving})
            </button>
            <button
              onClick={() => setDetailUnitMode('100g')}
              className={`flex-1 py-1.5 rounded-lg font-bold transition ${
                detailUnitMode === '100g' ? 'bg-cobalt text-white' : 'text-slate-300'
              }`}
            >
              Per 100g
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center font-mono text-xs bg-white/10 p-2.5 rounded-xl">
            <div>
              <div className="text-[10px] text-slate-400">KCAL</div>
              <div className="font-extrabold">{Math.round(selectedFood.kcal * detailRatio)}</div>
            </div>
            <div>
              <div className="text-[10px] text-cobalt-ice">PROT</div>
              <div className="font-extrabold text-cobalt-ice">
                {(selectedFood.p * detailRatio).toFixed(1)}g
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">CARB</div>
              <div className="font-extrabold">{(selectedFood.c * detailRatio).toFixed(1)}g</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">FAT</div>
              <div className="font-extrabold">{(selectedFood.f * detailRatio).toFixed(1)}g</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px] font-mono text-slate-300">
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
            className="w-full py-2.5 rounded-xl bg-cobalt text-white text-xs font-bold hover:bg-cobalt-deep transition"
          >
            Log {detailLabel} to Today
          </button>
        </div>
      )}
    </div>
  );
}
