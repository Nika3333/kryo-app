import { Plus, ScanLine, Search, Sparkles, X } from 'lucide-react';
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

  const quickActions: Array<{
    screen: ScreenId;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    wrap: string;
  }> = [
    {
      screen: 'ai-photo',
      label: 'Photo Scan',
      subtitle: 'Snap your plate',
      icon: <ScanLine className="w-5 h-5 stroke-[2.2]" />,
      wrap: 'bg-cobalt-soft text-cobalt'
    },
    {
      screen: 'barcode',
      label: 'Barcode',
      subtitle: 'Scan a package',
      icon: <i className="ph-duotone ph-barcode text-2xl" />,
      wrap: 'bg-sky-50 text-sky-600'
    },
    {
      screen: 'quick-add',
      label: 'AI Describe',
      subtitle: 'Type what you ate',
      icon: <Sparkles className="w-5 h-5 stroke-[2.2]" />,
      wrap: 'bg-violet-50 text-violet-600'
    },
    {
      screen: 'custom-meal',
      label: 'Custom Meal',
      subtitle: 'Build a recipe',
      icon: <i className="ph-duotone ph-cooking-pot text-2xl" />,
      wrap: 'bg-emerald-50 text-emerald-600'
    }
  ];

  return (
    <div className="p-4 pb-6 space-y-4 bg-frost min-h-full">
      {/* Clean Minimal Header */}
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

      {/* Clean Search Shortcut Bar */}
      <button
        onClick={() => onNavigate('search')}
        className="w-full px-4 py-3.5 rounded-2xl bg-white shadow-xs border border-slate-900/5 flex items-center gap-2.5 text-left active:scale-[0.99] transition"
      >
        <Search className="w-4 h-4 text-slate-400 shrink-0" />
        <span className="text-[13px] font-medium text-slate-400">Search foods or brands...</span>
      </button>

      {/* Modern 2x2 Action Grid */}
      <div className="grid grid-cols-2 gap-3 ios-fade-up">
        {quickActions.map(action => (
          <button
            key={action.screen}
            onClick={() => onNavigate(action.screen)}
            className="segment-card px-4 py-4 flex flex-col items-start gap-3 text-left active:scale-[0.97] transition"
          >
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${action.wrap}`}>
              {action.icon}
            </div>
            <div>
              <div className="text-[14px] font-extrabold text-obsidian leading-tight">
                {action.label}
              </div>
              <div className="text-[11px] font-medium text-slate-400 mt-0.5">
                {action.subtitle}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Compact Recent Foods */}
      {recentFoods.length > 0 && (
        <div className="space-y-2 pt-1 ios-fade-up">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Recent</h3>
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
