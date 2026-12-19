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
      .then(res => setRecentFoods(res.items.slice(0, 4)))
      .catch(() => {});
  }, []);

  return (
    <div className="p-4 pb-6 space-y-4 bg-frost min-h-full">
      <div className="flex items-center justify-between pt-0.5">
        <div>
          <span className="text-xs font-semibold text-cobalt">Quick Log</span>
          <h2 className="text-[24px] font-extrabold tracking-tight text-obsidian leading-tight">
            Add Meal
          </h2>
        </div>
        <button
          onClick={() => onNavigate('dashboard')}
          className="w-9 h-9 rounded-full bg-white shadow-xs flex items-center justify-center text-obsidian active:scale-95 transition"
        >
          <X className="w-4 h-4 stroke-[2.4]" />
        </button>
      </div>

      {/* Primary AI Scan & Barcode Cards */}
      <div className="grid grid-cols-2 gap-3 ios-fade-up">
        <button
          onClick={() => onNavigate('ai-photo')}
          className="hero-obsidian-card p-4 text-left space-y-3 active:scale-[0.97] transition"
        >
          <div className="w-11 h-11 rounded-2xl bg-white/20 text-white flex items-center justify-center">
            <ScanLine className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div>
            <div className="text-sm font-extrabold text-white">AI Photo Scan</div>
            <div className="text-[11px] text-white/80 mt-0.5 leading-snug">
              Snap a meal to estimate macros
            </div>
          </div>
        </button>

        <button
          onClick={() => onNavigate('barcode')}
          className="segment-card p-4 text-left space-y-3 active:scale-[0.97] transition"
        >
          <div className="w-11 h-11 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center">
            <i className="ph-duotone ph-barcode text-2xl" />
          </div>
          <div>
            <div className="text-sm font-extrabold text-obsidian">Barcode Scan</div>
            <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
              Scan packaged food UPCs
            </div>
          </div>
        </button>
      </div>

      {/* Smart Creation & Search */}
      <div className="space-y-2.5 ios-fade-up">
        <h3 className="text-sm font-extrabold text-obsidian px-1">More Ways to Log</h3>

        <button
          onClick={() => onNavigate('quick-add')}
          className="w-full segment-card p-3.5 flex items-center justify-between gap-3 active:scale-[0.98] transition text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <div className="text-[13px] font-bold text-obsidian">AI Description</div>
              <div className="text-xs text-slate-500">Describe what you ate in plain text</div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onNavigate('custom-meal')}
          className="w-full segment-card p-3.5 flex items-center justify-between gap-3 active:scale-[0.98] transition text-left"
        >
          <div className="flex items-center gap-3">
            <FoodBadge art="ph-cooking-pot" sizeClass="w-11 h-11" iconSize="text-2xl" />
            <div>
              <div className="text-[13px] font-bold text-obsidian">Custom Meal Builder</div>
              <div className="text-xs text-slate-500">Save and reuse your recipes</div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onNavigate('search')}
          className="w-full segment-card p-3.5 flex items-center justify-between gap-3 active:scale-[0.98] transition text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
              <Search className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <div className="text-[13px] font-bold text-obsidian">Search Foods</div>
              <div className="text-xs text-slate-500">Browse verified &amp; custom foods</div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      </div>

      {/* Recent Foods */}
      <div className="space-y-2 pt-0.5 ios-fade-up">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-extrabold text-obsidian">Recent Foods</h3>
          <button
            onClick={() => onNavigate('search')}
            className="text-xs font-bold text-cobalt"
          >
            View All
          </button>
        </div>
        <div className="space-y-2">
          {recentFoods.length === 0 ? (
            <div className="segment-card p-4 text-center text-xs text-slate-400">
              No recent foods yet. Logged meals will appear here.
            </div>
          ) : (
            recentFoods.map(food => (
              <div
                key={food.id}
                className="segment-card p-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FoodBadge art={food.art} sizeClass="w-10 h-10" iconSize="text-xl" />
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-obsidian truncate">{food.name}</div>
                    <div className="flex items-center gap-1.5 text-[11px] tabular-nums mt-0.5">
                      <span className="font-semibold text-slate-600">{food.kcal} kcal</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-600 font-semibold text-[10px] leading-none">
                        {food.p}g protein
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => onQuickLogFood(food)}
                  className="w-8 h-8 rounded-full bg-cobalt text-white flex items-center justify-center shrink-0 hover:bg-cobalt-deep active:scale-90 transition shadow-xs"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
