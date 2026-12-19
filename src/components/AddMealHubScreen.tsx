import { ChevronRight, Plus, ScanLine, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { kryoApi } from '../api/client';
import type { FoodItem, ScreenId } from '../types';
import { FoodBadge } from './FoodBadge';

interface AddMealHubScreenProps {
  onNavigate: (screen: ScreenId) => void;
  onQuickLogFood: (food: FoodItem) => void;
}

export function AddMealHubScreen({ onNavigate, onQuickLogFood }: AddMealHubScreenProps) {
  const [recentFoods, setRecentFoods] = useState<FoodItem[]>([]);

  useEffect(() => {
    kryoApi
      .searchFoods('', 'Recent')
      .then(res => setRecentFoods(res.items.slice(0, 5)))
      .catch(() => {});
  }, []);

  return (
    <div className="p-4 pb-6 space-y-3 bg-frost min-h-full">
      {/* Header */}
      <div className="flex items-center justify-between pt-0.5">
        <h2 className="text-[24px] font-extrabold tracking-tight text-obsidian leading-none">
          Add Meal
        </h2>
        <button
          onClick={() => onNavigate('dashboard')}
          aria-label="Close Add Meal"
          className="w-9 h-9 rounded-full bg-white border border-slate-900/5 shadow-xs flex items-center justify-center text-obsidian active:scale-95 transition"
        >
          <X className="w-4 h-4 stroke-[2.4]" />
        </button>
      </div>

      {/* Search Bar */}
      <button
        onClick={() => onNavigate('search')}
        className="w-full px-3.5 py-3 rounded-2xl bg-white shadow-xs border border-slate-900/5 flex items-center gap-2.5 text-left active:scale-[0.99] transition"
      >
        <Search className="w-4 h-4 text-slate-400 shrink-0" />
        <span className="text-[13px] font-medium text-slate-400">Search foods or brands...</span>
      </button>

      {/* Compact Balanced Actions — Zero Wasted Space */}
      <div className="space-y-2.5 ios-fade-up">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={() => onNavigate('ai-photo')}
            className="segment-card px-3.5 py-3 flex items-center gap-2.5 text-left active:scale-[0.97] transition"
          >
            <div className="w-10 h-10 rounded-xl bg-cobalt-soft text-cobalt flex items-center justify-center shrink-0">
              <ScanLine className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-extrabold text-obsidian leading-tight">
                Photo Scan
              </div>
              <div className="text-[10.5px] font-medium text-slate-400 truncate mt-0.5">
                Snap meal
              </div>
            </div>
          </button>

          <button
            onClick={() => onNavigate('barcode')}
            className="segment-card px-3.5 py-3 flex items-center gap-2.5 text-left active:scale-[0.97] transition"
          >
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-barcode text-2xl" />
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-extrabold text-obsidian leading-tight">
                Barcode
              </div>
              <div className="text-[10.5px] font-medium text-slate-400 truncate mt-0.5">
                Scan package
              </div>
            </div>
          </button>
        </div>

        <button
          onClick={() => onNavigate('quick-add')}
          className="segment-card w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left active:scale-[0.985] transition"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-extrabold text-obsidian leading-tight">
                AI Describe
              </div>
              <div className="text-[10.5px] font-medium text-slate-400 truncate mt-0.5">
                Type a meal or save as custom recipe
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
        </button>
      </div>

      {/* Compact Recent Foods */}
      {recentFoods.length > 0 && (
        <div className="space-y-1.5 pt-0.5 ios-fade-up">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Recent
            </h3>
            <button
              onClick={() => onNavigate('search')}
              className="text-[11px] font-bold text-cobalt"
            >
              See all
            </button>
          </div>
          <div className="segment-card overflow-hidden divide-y divide-slate-100">
            {recentFoods.map(food => (
              <div
                key={food.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FoodBadge art={food.art} sizeClass="w-9 h-9" iconSize="text-lg" />
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-obsidian truncate">{food.name}</div>
                    <div className="text-[10.5px] font-medium text-slate-400 tabular-nums">
                      {food.kcal} kcal · {food.p}g P
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => onQuickLogFood(food)}
                  aria-label={`Log ${food.name}`}
                  className="liquid-glass-btn w-8 h-8 rounded-full flex items-center justify-center shrink-0 active:scale-90 transition"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
