import { ChevronRight, Plus, ScanLine, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { kryoApi } from '../api/client';
import type { FoodItem, ScreenId } from '../types';
import { FoodBadge } from './FoodBadge';

interface AddMealHubScreenProps {
  onClose: () => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenSearch: () => void;
  onQuickLogFood: (food: FoodItem) => void;
}

export function AddMealHubScreen({
  onClose,
  onNavigate,
  onOpenSearch,
  onQuickLogFood
}: AddMealHubScreenProps) {
  const [recentFoods, setRecentFoods] = useState<FoodItem[]>([]);

  useEffect(() => {
    kryoApi
      .searchFoods('', 'Recent')
      .then(res => setRecentFoods(res.items.slice(0, 3)))
      .catch(() => {});
  }, []);

  const pick = (screen: ScreenId) => {
    onClose();
    onNavigate(screen);
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end bg-obsidian/40 backdrop-blur-[3px] animate-[fadeIn_0.18s_ease-out]">
      {/* Tap outside to dismiss */}
      <button
        type="button"
        aria-label="Dismiss Add Meal"
        onClick={onClose}
        className="flex-1 w-full cursor-default"
      />

      {/* Slide-up iOS Sheet */}
      <div className="sheet-slide-up w-full max-w-[412px] mx-auto bg-frost rounded-t-[32px] px-4 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-16px_48px_-16px_rgba(0,0,0,0.28)] space-y-3 max-h-[82dvh] overflow-y-auto phone-scroll border-t border-white/60">
        {/* Grab Handle */}
        <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto" />

        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-extrabold tracking-tight text-obsidian leading-none pl-0.5">
            Add Meal
          </h2>
          <button
            onClick={onClose}
            aria-label="Close Add Meal"
            className="w-8 h-8 rounded-full bg-white border border-slate-900/5 shadow-xs flex items-center justify-center text-obsidian active:scale-95 transition"
          >
            <X className="w-4 h-4 stroke-[2.4]" />
          </button>
        </div>

        {/* Direct Search Shortcut (auto-focuses Search input on open) */}
        <button
          onClick={() => {
            onClose();
            onOpenSearch();
          }}
          className="w-full px-3.5 py-2.5 rounded-2xl bg-white shadow-xs border border-slate-900/5 flex items-center gap-2.5 text-left active:scale-[0.99] transition"
        >
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="text-[13px] font-medium text-slate-400">Search foods or brands...</span>
        </button>

        {/* Stacked Mode List: Photo -> Barcode -> AI Describe */}
        <div className="segment-card overflow-hidden divide-y divide-slate-100">
          <button
            onClick={() => pick('ai-photo')}
            className="w-full px-3.5 py-3 flex items-center gap-3 text-left active:bg-frost transition"
          >
            <div className="w-10 h-10 rounded-xl bg-cobalt-soft text-cobalt flex items-center justify-center shrink-0">
              <ScanLine className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-extrabold text-obsidian leading-tight">
                Photo Scan
              </div>
              <div className="text-[11px] font-medium text-slate-400 mt-0.5">
                Snap your plate for calories &amp; macros
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
          </button>

          <button
            onClick={() => pick('barcode')}
            className="w-full px-3.5 py-3 flex items-center gap-3 text-left active:bg-frost transition"
          >
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-barcode text-2xl" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-extrabold text-obsidian leading-tight">
                Barcode
              </div>
              <div className="text-[11px] font-medium text-slate-400 mt-0.5">
                Scan a package or enter UPC
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
          </button>

          <button
            onClick={() => pick('quick-add')}
            className="w-full px-3.5 py-3 flex items-center gap-3 text-left active:bg-frost transition"
          >
            <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-extrabold text-obsidian leading-tight">
                AI Describe
              </div>
              <div className="text-[11px] font-medium text-slate-400 mt-0.5">
                Type a meal or save as custom recipe
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
          </button>
        </div>

        {/* Compact Recent Quick-Log */}
        {recentFoods.length > 0 && (
          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                Recent
              </h3>
              <button
                onClick={() => {
                  onClose();
                  onOpenSearch();
                }}
                className="text-[11px] font-bold text-cobalt"
              >
                See all
              </button>
            </div>
            <div className="segment-card overflow-hidden divide-y divide-slate-100">
              {recentFoods.map(food => (
                <div
                  key={food.id}
                  className="px-3.5 py-2 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FoodBadge art={food.art} sizeClass="w-8 h-8" iconSize="text-base" />
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-bold text-obsidian truncate">
                        {food.name}
                      </div>
                      <div className="text-[10px] font-medium text-slate-400 tabular-nums">
                        {food.kcal} kcal · {food.p}g P
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => onQuickLogFood(food)}
                    aria-label={`Log ${food.name}`}
                    className="liquid-glass-btn w-7 h-7 rounded-full flex items-center justify-center shrink-0 active:scale-90 transition"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
