import { Calendar, ChevronRight, Plus, ScanLine, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { kryoApi } from '../api/client';
import type { FoodItem, ScreenId } from '../types';
import { FoodBadge } from './FoodBadge';

interface AddMealHubScreenProps {
  selectedDate: string;
  todayStr: string;
  onSelectDate: (date: string) => void;
  onClose: () => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenSearch: () => void;
  onQuickLogFood: (food: FoodItem) => void;
}

function getOffsetDate(baseIso: string, deltaDays: number): string {
  const d = new Date(`${baseIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function formatShortDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function AddMealHubScreen({
  selectedDate,
  todayStr,
  onSelectDate,
  onClose,
  onNavigate,
  onOpenSearch,
  onQuickLogFood
}: AddMealHubScreenProps) {
  const yesterdayStr = getOffsetDate(todayStr, -1);
  const isToday = selectedDate === todayStr;
  const isYesterday = selectedDate === yesterdayStr;
  const isCustomDate = !isToday && !isYesterday;
  const [recentFoods, setRecentFoods] = useState<FoodItem[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [closing, setClosing] = useState(false);

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    startY: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
    baseOffset: number;
  } | null>(null);

  useEffect(() => {
    kryoApi
      .searchFoods('', 'Recent')
      .then(res => setRecentFoods(res.items.slice(0, 10)))
      .catch(() => {});
  }, []);

  // Compute the closed/half offset in px so the sheet sits at ~64dvh by default and 100dvh when expanded
  const getHalfOffset = () => Math.round((window.innerHeight || 800) * 0.34);

  const dismiss = () => {
    setClosing(true);
    window.setTimeout(() => onClose(), 260);
  };

  const pick = (screen: ScreenId) => {
    setClosing(true);
    window.setTimeout(() => {
      onClose();
      onNavigate(screen);
    }, 180);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = sheetRef.current;
    if (!el) return;
    el.setPointerCapture(e.pointerId);
    el.style.transition = 'none';
    const baseOffset = expanded ? 0 : getHalfOffset();
    dragRef.current = {
      startY: e.clientY,
      lastY: e.clientY,
      lastTime: performance.now(),
      velocityY: 0,
      baseOffset
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const el = sheetRef.current;
    if (!drag || !el) return;

    const now = performance.now();
    const dt = Math.max(1, now - drag.lastTime);
    drag.velocityY = (e.clientY - drag.lastY) / dt; // px/ms (+ down, - up)
    drag.lastY = e.clientY;
    drag.lastTime = now;

    const rawOffset = drag.baseOffset + (e.clientY - drag.startY);
    const clamped = Math.max(0, rawOffset);
    el.style.transform = `translate3d(0, ${clamped}px, 0)`;
  };

  const onPointerUp = () => {
    const drag = dragRef.current;
    const el = sheetRef.current;
    if (!drag || !el) return;
    dragRef.current = null;

    const vh = window.innerHeight || 800;
    const halfOffset = getHalfOffset();
    const currentOffset = Math.max(0, drag.baseOffset + (drag.lastY - drag.startY));

    el.style.transition = '';
    el.style.transform = '';

    // Fast upward flick or dragged past midpoint -> snap to fullscreen
    if (drag.velocityY < -0.45 || (!expanded && currentOffset < halfOffset - 45)) {
      setExpanded(true);
      return;
    }

    // Fast downward flick or dragged well below half -> close
    if (drag.velocityY > 0.65 || currentOffset > halfOffset + vh * 0.22) {
      dismiss();
      return;
    }

    // Downward pull from fullscreen -> collapse back to half
    if (expanded && currentOffset > 65) {
      setExpanded(false);
      return;
    }
  };

  const translateY = closing ? '100%' : expanded ? '0px' : '34dvh';

  return (
    <div
      className={`fixed inset-0 z-40 flex flex-col justify-end bg-obsidian/40 backdrop-blur-[3px] transition-opacity duration-250 ${
        closing ? 'opacity-0 pointer-events-none' : 'ios-backdrop-in'
      }`}
    >
      {/* Tap outside to dismiss */}
      <button
        type="button"
        aria-label="Dismiss Add Meal"
        onClick={dismiss}
        className="flex-1 w-full cursor-default"
      />

      {/* 60fps GPU-accelerated iOS Sheet Slider */}
      <div
        ref={sheetRef}
        className={`ios-sheet-spring fixed bottom-0 left-0 right-0 h-[100dvh] w-full max-w-[412px] mx-auto bg-frost flex flex-col shadow-[0_-16px_48px_-16px_rgba(0,0,0,0.3)] border-t border-white/60 overflow-hidden ${
          expanded ? 'rounded-t-none' : 'rounded-t-[32px]'
        }`}
        style={{ transform: `translate3d(0, ${translateY}, 0)` }}
      >
        {/* Drag Handle & Header Zone */}
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={`px-4 pb-2.5 shrink-0 touch-none cursor-grab active:cursor-grabbing select-none ${
            expanded ? 'pt-[max(0.75rem,env(safe-area-inset-top))]' : 'pt-2.5'
          }`}
        >
          <button
            type="button"
            aria-label={expanded ? 'Collapse sheet' : 'Expand sheet'}
            onPointerDown={e => e.stopPropagation()}
            onClick={() => setExpanded(v => !v)}
            className="block w-12 h-1.5 rounded-full bg-slate-300 mx-auto mb-3 active:bg-slate-400 transition"
          />
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-extrabold tracking-tight text-obsidian leading-none pl-0.5">
              Add Meal
            </h2>
            <button
              type="button"
              onPointerDown={e => e.stopPropagation()}
              onClick={dismiss}
              aria-label="Close Add Meal"
              className="w-8 h-8 rounded-full bg-white border border-slate-900/5 shadow-xs flex items-center justify-center text-obsidian active:scale-90 transition"
            >
              <X className="w-4 h-4 stroke-[2.4]" />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Content */}
        <div className="flex-1 overflow-y-auto phone-scroll px-4 pb-[max(2rem,env(safe-area-inset-bottom))] space-y-3">
          {/* Log Date Picker: Today / Yesterday / Any Date */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-white border border-slate-900/5 shadow-xs">
              <button
                type="button"
                onClick={() => onSelectDate(todayStr)}
                className={`py-1.5 rounded-full text-[11.5px] font-bold transition active:scale-95 ${
                  isToday ? 'bg-cobalt text-white shadow-xs' : 'text-slate-500'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => onSelectDate(yesterdayStr)}
                className={`py-1.5 rounded-full text-[11.5px] font-bold transition active:scale-95 ${
                  isYesterday ? 'bg-cobalt text-white shadow-xs' : 'text-slate-500'
                }`}
              >
                Yesterday
              </button>
              <label
                className={`relative py-1.5 rounded-full text-[11.5px] font-bold transition flex items-center justify-center gap-1 cursor-pointer active:scale-95 ${
                  isCustomDate ? 'bg-cobalt text-white shadow-xs' : 'text-slate-500'
                }`}
              >
                <Calendar className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  {isCustomDate ? formatShortDate(selectedDate) : 'Pick Date'}
                </span>
                <input
                  type="date"
                  max={todayStr}
                  value={selectedDate}
                  onChange={e => {
                    if (e.target.value) onSelectDate(e.target.value);
                  }}
                  className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                />
              </label>
            </div>
            {!isToday && (
              <div className="px-2 text-[11px] font-semibold text-cobalt text-center">
                Logging to {isYesterday ? 'Yesterday' : formatShortDate(selectedDate)}
              </div>
            )}
          </div>

          {/* Direct Search Shortcut (auto-focuses Search input on open) */}
          <button
            onClick={() => {
              setClosing(true);
              window.setTimeout(() => {
                onClose();
                onOpenSearch();
              }, 160);
            }}
            className="w-full px-3.5 py-3 rounded-2xl bg-white shadow-xs border border-slate-900/5 flex items-center gap-2.5 text-left active:scale-[0.98] transition"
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
                    setClosing(true);
                    window.setTimeout(() => {
                      onClose();
                      onOpenSearch();
                    }, 160);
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
