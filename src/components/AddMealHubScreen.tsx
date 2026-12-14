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
    <div className="p-4 pb-8 space-y-4 bg-frost min-h-full">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-cobalt">
            Quick Logging Hub
          </span>
          <h2 className="text-xl font-extrabold tracking-tight text-obsidian">Add Meal</h2>
        </div>
        <button
          onClick={() => onNavigate('dashboard')}
          className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-obsidian"
        >
          <X className="w-4 h-4 stroke-[2.2]" />
        </button>
      </div>

      {/* ZONE A: HERO AI SCAN & BARCODE CARDS */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => onNavigate('ai-photo')}
          className="hero-obsidian-card p-4 text-left space-y-3 hover:opacity-95 transition shadow-md"
        >
          <div className="w-11 h-11 rounded-2xl bg-cobalt text-white flex items-center justify-center">
            <ScanLine className="w-6 h-6 stroke-[2.2]" />
          </div>
          <div>
            <div className="text-sm font-extrabold text-white">AI Photo Scan</div>
            <div className="text-[11px] text-slate-300 mt-0.5 leading-snug">
              Snap plate for instant gram &amp; macro detection
            </div>
          </div>
        </button>

        <button
          onClick={() => onNavigate('barcode')}
          className="segment-card p-4 text-left space-y-3 hover:border-cobalt transition"
        >
          <div className="w-11 h-11 rounded-2xl bg-cobalt-soft border border-cobalt/20 text-cobalt flex items-center justify-center">
            <i className="ph-duotone ph-barcode text-2xl" />
          </div>
          <div>
            <div className="text-sm font-extrabold text-obsidian">Barcode Scan</div>
            <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
              Scan packaged UPC &amp; adjust servings
            </div>
          </div>
        </button>
      </div>

      {/* ZONE B: AI DESCRIPTION, CUSTOM MEAL & SEARCH FOOD */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-500 px-1">
          Smart Creation &amp; Search
        </h3>

        <button
          onClick={() => onNavigate('quick-add')}
          className="w-full segment-card p-3.5 flex items-center justify-between gap-3 hover:border-cobalt transition text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-cobalt text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-obsidian">AI Meal Description</div>
              <div className="text-[11px] text-slate-500">
                Type or speak what you ate in plain text
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onNavigate('custom-meal')}
          className="w-full segment-card p-3.5 flex items-center justify-between gap-3 hover:border-cobalt transition text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-obsidian text-cobalt-ice flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-cooking-pot text-2xl" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-obsidian">Custom Meal Builder</div>
              <div className="text-[11px] text-slate-500">
                Combine ingredients &amp; save reusable recipes
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onNavigate('search')}
          className="w-full segment-card p-3.5 flex items-center justify-between gap-3 hover:border-cobalt transition text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-frost border border-slate-200 text-obsidian flex items-center justify-center shrink-0">
              <Search className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-obsidian">Search Food Database</div>
              <div className="text-[11px] text-slate-500">
                Browse 4.2M+ verified USDA &amp; brand foods
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      </div>

      {/* ZONE C: RECENT FOODS ONE-TAP LOG */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-500">
            Recent Foods
          </h3>
          <button
            onClick={() => onNavigate('search')}
            className="text-[11px] font-mono font-bold text-cobalt"
          >
            View All
          </button>
        </div>
        <div className="space-y-2">
          {recentFoods.map(food => (
            <div key={food.id} className="segment-card p-2.5 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <FoodBadge art={food.art} sizeClass="w-10 h-10" iconSize="text-xl" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-obsidian truncate">{food.name}</div>
                  <div className="text-[10px] font-mono text-slate-500">
                    {food.serving} · <span className="text-cobalt font-bold">P {food.p}g</span> ·{' '}
                    {food.kcal} kcal
                  </div>
                </div>
              </div>
              <button
                onClick={() => onQuickLogFood(food)}
                className="w-8 h-8 rounded-xl bg-cobalt text-white flex items-center justify-center shrink-0 hover:bg-cobalt-deep transition"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
