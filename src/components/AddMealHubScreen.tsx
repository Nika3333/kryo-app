import { ChevronRight, Plus, ScanLine, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { kryoApi } from '../api/client';
import type { FoodItem, ScreenId } from '../types';
import { FoodBadge } from './FoodBadge';

interface AddMealHubScreenProps {
  onClose: () => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenSearch: () => void;
  onQuickLogFood: (food: FoodItem) => void;
}

const SNAP_HALF = 62; // dvh (slightly higher default)
const SNAP_FULL = 92; // dvh (near full-screen)

export function AddMealHubScreen({
  onClose,
  onNavigate,
  onOpenSearch,
  onQuickLogFood
}: AddMealHubScreenProps) {
  const [recentFoods, setRecentFoods] = useState<FoodItem[]>([]);
  const [sheetHeightVh, setSheetHeightVh] = useState<number>(SNAP_HALF);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ y: number; startVh: number } | null>(null);

  useEffect(() => {
    kryoApi
      .searchFoods('', 'Recent')
      .then(res => setRecentFoods(res.items.slice(0, 8)))
      .catch(() => {});
  }, []);

  const pick = (screen: ScreenId) => {
    onClose();
    onNavigate(screen);
  };

  const onDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = { y: e.clientY, startVh: sheetHeightVh };
  };

  const onDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const vh = window.innerHeight || 800;
    const deltaY = dragStartRef.current.y - e.clientY;
    const nextVh = dragStartRef.current.startVh + (deltaY / vh) * 100;
    setSheetHeightVh(Math.max(20, Math.min(96, nextVh)));
  };

  const onDragEnd = () => {
    if (!dragStartRef.current) return;
    setDragging(false);
    const current = sheetHeightVh;
    const start = dragStartRef.current.startVh;
    dragStartRef.current = null;

    if (current < 38) {
      onClose();
      return;
    }
    if (current > 76 || (start === SNAP_HALF && current > SNAP_HALF + 8)) {
      setSheetHeightVh(SNAP_FULL);
      return;
    }
    setSheetHeightVh(SNAP_HALF);
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end bg-obsidian/40 backdrop-blur-[3px]">
      {/* Tap outside to dismiss */}
      <button
        type="button"
        aria-label="Dismiss Add Meal"
        onClick={onClose}
        className="flex-1 w-full cursor-default"
      />

      {/* Draggable Instagram/TikTok-style iOS Bottom Sheet */}
      <div
        className={`sheet-slide-up w-full max-w-[412px] mx-auto bg-frost rounded-t-[32px] flex flex-col shadow-[0_-16px_48px_-16px_rgba(0,0,0,0.3)] border-t border-white/60 overflow-hidden ${
          dragging ? '' : 'transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
        }`}
        style={{ height: `${sheetHeightVh}dvh` }}
      >
        {/* Drag Handle & Header Zone */}
        <div
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
          className="px-4 pt-2.5 pb-2.5 shrink-0 touch-none cursor-grab active:cursor-grabbing select-none"
        >
          <div className="w-11 h-1.5 rounded-full bg-slate-300 mx-auto mb-3" />
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-extrabold tracking-tight text-obsidian leading-none pl-0.5">
              Add Meal
            </h2>
            <button
              type="button"
              onPointerDown={e => e.stopPropagation()}
              onClick={onClose}
              aria-label="Close Add Meal"
              className="w-8 h-8 rounded-full bg-white border border-slate-900/5 shadow-xs flex items-center justify-center text-obsidian active:scale-95 transition"
            >
              <X className="w-4 h-4 stroke-[2.4]" />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Content */}
        <div className="flex-1 overflow-y-auto phone-scroll px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-3">
          {/* Direct Search Shortcut (auto-focuses Search input on open) */}
          <button
            onClick={() => {
              onClose();
              onOpenSearch();
            }}
            className="w-full px-3.5 py-3 rounded-2xl bg-white shadow-xs border border-slate-900/5 flex items-center gap-2.5 text-left active:scale-[0.99] transition"
          >
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="text-[13px] font-medium text-slate-400">
              Search foods or brands...
            </span>
          </button>

          {/* Stacked Mode List: Photo -> Barcode -> AI Describe */}
          <div className="segment-card overflow-hidden divide-y divide-slate-100">
            <button
              onClick={() => pick('ai-photo')}
              className="w-full px-3.5 py-3.5 flex items-center gap-3 text-left active:bg-frost transition"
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
              className="w-full px-3.5 py-3.5 flex items-center gap-3 text-left active:bg-frost transition"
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
              className="w-full px-3.5 py-3.5 flex items-center gap-3 text-left active:bg-frost transition"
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

          {/* Recent Quick-Log */}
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
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FoodBadge art={food.art} name={food.name} sizeClass="w-9 h-9" iconSize="text-lg" />
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-obsidian truncate">
                          {food.name}
                        </div>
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
      </div>
    </div>
  );
}
