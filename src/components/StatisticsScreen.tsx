import { Check, ChevronLeft, ChevronRight, Flame, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { kryoApi } from '../api/client';
import type { DailyLogsResponse, ExpenditureAnalytics, MealLog, UserProfile, WeeklyDaySummary } from '../types';
import { FoodBadge } from './FoodBadge';

interface StatisticsScreenProps {
  profile: UserProfile;
  weekDays: WeeklyDaySummary[];
  onApplyCheckInSuccess: () => Promise<void>;
  onProfileUpdated: (updated: UserProfile) => void;
  onToast: (msg: string) => void;
  onOpenAddForDate?: (date: string) => void;
}

type GraphStyle = 'bars' | 'line';

const GRAPH_STYLE_KEY = 'kryo_stats_graph_style_v1';
const WEEKDAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function readSavedGraphStyle(): GraphStyle {
  try {
    const val = localStorage.getItem(GRAPH_STYLE_KEY);
    if (val === 'bars' || val === 'line') return val;
  } catch {
    // Ignore storage errors
  }
  return 'bars';
}

function compactKcal(val: number): string {
  if (!val || val <= 0) return '0';
  if (val >= 1000) return `${(val / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.round(val));
}

export function StatisticsScreen({
  profile,
  weekDays,
  onApplyCheckInSuccess,
  onProfileUpdated,
  onToast,
  onOpenAddForDate
}: StatisticsScreenProps) {
  const [analytics, setAnalytics] = useState<ExpenditureAnalytics | null>(null);
  const [monthLogs, setMonthLogs] = useState<WeeklyDaySummary[]>(weekDays);
  const [weighInInput, setWeighInInput] = useState('');
  const [loggingWeight, setLoggingWeight] = useState(false);
  const [selectedDay, setSelectedDay] = useState<DailyLogsResponse | null>(null);
  const [loadingDay, setLoadingDay] = useState(false);
  const [editingMeal, setEditingMeal] = useState<MealLog | null>(null);
  const [editDraft, setEditDraft] = useState({ name: '', grams: '', kcal: '', p: '', c: '', f: '' });
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingMealId, setDeletingMealId] = useState<string | null>(null);
  const [graphRange, setGraphRange] = useState<'day' | 'week' | 'month'>('week');
  const [todayHourly, setTodayHourly] = useState<Array<{ label: string; kcal: number }>>([]);

  useEffect(() => {
    if (graphRange !== 'day') return;
    const todayIso = new Date().toISOString().slice(0, 10);
    kryoApi
      .getDailyLogs(todayIso)
      .then(res => {
        const buckets = [
          { label: '08h', hours: [6, 7, 8, 9] },
          { label: '11h', hours: [10, 11, 12] },
          { label: '14h', hours: [13, 14, 15] },
          { label: '17h', hours: [16, 17, 18] },
          { label: '20h', hours: [19, 20, 21] },
          { label: '22h', hours: [22, 23, 0, 1, 2, 3, 4, 5] }
        ];
        const sums = buckets.map(b => {
          const kcal = res.meals.reduce((acc, m) => {
            const hh = Number(String(m.time || '12:00').split(':')[0]);
            return b.hours.includes(hh) ? acc + Number(m.kcal || 0) : acc;
          }, 0);
          return { label: b.label, kcal: Math.round(kcal) };
        });
        setTodayHourly(sums);
      })
      .catch(() => setTodayHourly([]));
  }, [graphRange]);

  const openCalendarDay = async (dateStr: string) => {
    if (loadingDay) return;
    setLoadingDay(true);
    setEditingMeal(null);
    try {
      const res = await kryoApi.getDailyLogs(dateStr);
      setSelectedDay(res);
    } catch {
      onToast('Could not load that day');
    } finally {
      setLoadingDay(false);
    }
  };

  const startEditDayMeal = (meal: MealLog) => {
    setEditingMeal(meal);
    setEditDraft({
      name: meal.name,
      grams: String(meal.grams),
      kcal: String(meal.kcal),
      p: String(meal.p),
      c: String(meal.c),
      f: String(meal.f)
    });
  };

  const handleEditDayGrams = (nextRaw: string) => {
    if (!editingMeal) return;
    const baseGrams = Number(editingMeal.grams);
    const nextGrams = Number(nextRaw);
    if (
      nextRaw.trim() === '' ||
      !Number.isFinite(nextGrams) ||
      nextGrams < 0 ||
      !Number.isFinite(baseGrams) ||
      baseGrams <= 0
    ) {
      setEditDraft(prev => ({ ...prev, grams: nextRaw }));
      return;
    }
    const factor = nextGrams / baseGrams;
    const round1 = (n: number) => String(Math.round(n * 10) / 10);
    setEditDraft(prev => ({
      ...prev,
      grams: nextRaw,
      kcal: String(Math.round(editingMeal.kcal * factor)),
      p: round1(editingMeal.p * factor),
      c: round1(editingMeal.c * factor),
      f: round1(editingMeal.f * factor)
    }));
  };

  const saveEditDayMeal = async () => {
    if (!selectedDay || !editingMeal) return;
    setSavingEdit(true);
    try {
      const fresh = await kryoApi.updateMeal(
        editingMeal.id,
        {
          name: editDraft.name.trim() || editingMeal.name,
          grams: Number(editDraft.grams) || editingMeal.grams,
          kcal: Number(editDraft.kcal) || 0,
          p: Number(editDraft.p) || 0,
          c: Number(editDraft.c) || 0,
          f: Number(editDraft.f) || 0
        },
        selectedDay.date
      );
      setSelectedDay(fresh);
      setEditingMeal(null);
      onApplyCheckInSuccess().catch(() => {});
      onToast('Meal updated');
    } catch {
      onToast('Could not update meal');
    } finally {
      setSavingEdit(false);
    }
  };

  const deleteDayMeal = async (mealId: string) => {
    if (!selectedDay || deletingMealId) return;
    setDeletingMealId(mealId);
    try {
      const fresh = await kryoApi.deleteMeal(mealId, selectedDay.date);
      setSelectedDay(fresh);
      if (editingMeal?.id === mealId) setEditingMeal(null);
      onApplyCheckInSuccess().catch(() => {});
      onToast('Meal deleted');
    } catch {
      onToast('Could not delete meal');
    } finally {
      setDeletingMealId(null);
    }
  };
  const [graphStyle, setGraphStyle] = useState<GraphStyle>(readSavedGraphStyle);
  const [viewMonth, setViewMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const activeGoal = profile.goalStrategy || 'Cut (-0.5 kg/wk)';
  const isImperial = profile.units.includes('Imperial');
  const weightUnit = isImperial ? 'lb' : 'kg';
  const fmtWeight = (kg: number) =>
    isImperial ? (kg * 2.20462).toFixed(1) : kg.toFixed(1);

  const changeGraphStyle = (next: GraphStyle) => {
    setGraphStyle(next);
    try {
      localStorage.setItem(GRAPH_STYLE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  async function loadAnalytics() {
    const [exp, logs] = await Promise.all([
      kryoApi.getExpenditureAnalytics('30d', activeGoal),
      kryoApi.getWeeklyLogs(undefined, 42).catch(() => ({ days: weekDays }))
    ]);
    setAnalytics(exp);
    if (logs?.days?.length) setMonthLogs(logs.days);
  }

  useEffect(() => {
    loadAnalytics().catch(() => {});
  }, [activeGoal]);

  async function handleWeighIn() {
    const normalized = weighInInput.trim().replace(',', '.');
    const raw = parseFloat(normalized);
    if (!Number.isFinite(raw) || raw < (isImperial ? 45 : 20) || raw > (isImperial ? 880 : 400)) {
      onToast(`Enter a valid weight (${weightUnit})`);
      return;
    }
    const kgValue = Math.round((isImperial ? raw / 2.20462 : raw) * 10) / 10;
    setLoggingWeight(true);
    try {
      await kryoApi.logWeighIn(kgValue);
      const updatedProfile = await kryoApi.updateUserProfile({ weightKg: kgValue }).catch(() => null);
      if (updatedProfile) onProfileUpdated(updatedProfile);
      setWeighInInput('');
      await loadAnalytics();
      await onApplyCheckInSuccess();
      onToast(`Logged ${raw.toFixed(1)} ${weightUnit}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to log weight');
    } finally {
      setLoggingWeight(false);
    }
  }

  // Map date -> day summary
  const dayMap = useMemo(() => {
    const map = new Map<string, WeeklyDaySummary>();
    for (const d of weekDays) map.set(d.date, d);
    for (const d of monthLogs) map.set(d.date, d);
    return map;
  }, [weekDays, monthLogs]);

  // Compute consecutive logging streak ending today (or yesterday)
  const streakDays = useMemo(() => {
    let streak = 0;
    const cursor = new Date();
    for (let i = 0; i < 60; i++) {
      const iso = cursor.toISOString().slice(0, 10);
      const entry = dayMap.get(iso);
      if (entry && entry.kcal > 0) {
        streak += 1;
      } else if (i > 0) {
        break;
      }
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }, [dayMap]);

  // Full calendar grid for viewMonth (Monday-first)
  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon=0 ... Sun=6
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ date: string; day: number } | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ date: iso, day: d });
    }
    return cells;
  }, [viewMonth]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const monthLabel = viewMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const weeklyBars = analytics?.weeklyBars || [
    { day: 'W1', date: '', val: 2440, pct: 72 },
    { day: 'W2', date: '', val: 2475, pct: 78 },
    { day: 'W3', date: '', val: 2510, pct: 86 },
    { day: 'W4', date: '', val: 2540, pct: 95 }
  ];

  // Build chart series according to selected range (Day by hours / Week 7d / Month 30d)
  const sevenSeries = useMemo(() => {
    if (graphRange === 'day') {
      return todayHourly.map((b, i) => ({
        date: `h_${i}`,
        label: b.label,
        kcal: b.kcal,
        pct: 0,
        mealCount: b.kcal > 0 ? 1 : 0
      }));
    }
    if (graphRange === 'month') {
      const last28 = monthLogs.slice(-28);
      const weeks: Array<{ date: string; label: string; kcal: number; pct: number; mealCount: number }> = [];
      for (let i = 0; i < 4; i++) {
        const slice = last28.slice(i * 7, (i + 1) * 7);
        const loggedDays = slice.filter(d => (d.kcal || 0) > 0);
        const sumKcal = Math.round(slice.reduce((s, d) => s + (d.kcal || 0), 0));
        weeks.push({
          date: slice[0]?.date || `wk_${i + 1}`,
          label: `Week ${i + 1}`,
          kcal: sumKcal,
          pct: 0,
          mealCount: loggedDays.length
        });
      }
      return weeks;
    }
    return weekDays.slice(-7).map(d => ({
      ...d,
      label: new Date(`${d.date}T12:00:00`)
        .toLocaleDateString('en-US', { weekday: 'short' })
        .slice(0, 2)
    }));
  }, [graphRange, todayHourly, monthLogs, weekDays]);

  const maxSeriesVal = Math.max(
    graphRange === 'day'
      ? 500
      : graphRange === 'month'
        ? (profile.targetKcal || 2000) * 7
        : profile.targetKcal || 2000,
    ...sevenSeries.map(d => d.kcal || 0)
  );

  // Weight delta vs goal
  const currentKg = analytics?.scaleWeightKg ?? profile.weightKg;
  const diffKg = Math.round((currentKg - profile.targetWeightKg) * 10) / 10;
  const diffDisplay = isImperial
    ? `${(Math.abs(diffKg) * 2.20462).toFixed(1)} lb`
    : `${Math.abs(diffKg).toFixed(1)} kg`;

  // SVG line chart points using active series (Day / Week / Month)
  const lineW = 300;
  const lineH = 104;
  const lineSeries = sevenSeries.map(d => ({
    val: Math.round(d.kcal || 0),
    label: d.label,
    date: d.date
  }));
  const lineTotal7d = lineSeries.reduce((s, d) => s + d.val, 0);
  const lineAvg7d = lineSeries.length ? Math.round(lineTotal7d / lineSeries.length) : 0;
  const lineTarget =
    graphRange === 'day'
      ? 0
      : graphRange === 'month'
        ? (profile.targetKcal || 2000) * 7
        : profile.targetKcal || 2000;
  const lineMaxRaw = Math.max(lineTarget, ...lineSeries.map(b => b.val), 100);
  const lineMax = Math.ceil(lineMaxRaw * 1.15);
  const linePoints = lineSeries.map((b, i) => {
    const x =
      lineSeries.length > 1
        ? 18 + (i / (lineSeries.length - 1)) * (lineW - 36)
        : lineW / 2;
    const norm = Math.max(0, Math.min(1, b.val / Math.max(1, lineMax)));
    const y = lineH - 14 - norm * (lineH - 36);
    return { x, y, val: b.val, label: b.label, date: b.date };
  });
  const targetY = lineH - 14 - Math.min(1, lineTarget / Math.max(1, lineMax)) * (lineH - 36);
  const linePath = linePoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath =
    linePoints.length > 0
      ? `${linePath} L ${linePoints[linePoints.length - 1].x} ${lineH - 8} L ${linePoints[0].x} ${lineH - 8} Z`
      : '';

  return (
    <div className="p-4 pb-6 space-y-4 bg-frost min-h-full">
      {/* Header (no duplicate streak pill) */}
      <div className="flex items-center justify-between pt-0.5">
        <h2 className="text-[24px] font-extrabold tracking-tight text-obsidian leading-none">
          Statistics
        </h2>
      </div>

      {/* Compact Streak & Weight Change Strip */}
      <div className="grid grid-cols-2 gap-2.5 tabular-nums">
        <div className="ios-fade-up segment-card px-4 py-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold text-slate-400">Food Streak</div>
            <div className="text-sm font-extrabold text-obsidian leading-tight">
              {streakDays} {streakDays === 1 ? 'day' : 'days'}
            </div>
          </div>
        </div>

        <div className="ios-fade-up segment-card px-4 py-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-cobalt-soft text-cobalt flex items-center justify-center shrink-0">
            <i className="ph-duotone ph-trend-down text-lg" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold text-slate-400">To Goal</div>
            <div className="text-sm font-extrabold text-obsidian leading-tight truncate">
              {diffKg === 0 ? 'Reached' : `${diffDisplay} ${diffKg > 0 ? 'left' : 'above'}`}
            </div>
          </div>
        </div>
      </div>

      {/* Full Monthly Calendar Card */}
      <div className="ios-fade-up segment-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <button
            onClick={() =>
              setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))
            }
            aria-label="Previous month"
            className="w-8 h-8 rounded-full bg-frost text-slate-600 flex items-center justify-center active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-extrabold text-obsidian">{monthLabel}</span>
          <button
            onClick={() =>
              setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))
            }
            aria-label="Next month"
            className="w-8 h-8 rounded-full bg-frost text-slate-600 flex items-center justify-center active:scale-95 transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAY_LABELS.map((w, idx) => (
            <span key={idx} className="text-[10px] font-bold text-slate-400 pb-1">
              {w}
            </span>
          ))}
          {calendarCells.map((cell, idx) => {
            if (!cell) return <div key={`empty-${idx}`} />;
            const log = dayMap.get(cell.date);
            const hasData = Boolean(log && log.kcal > 0);
            const isOver = Boolean(log && log.kcal > (profile.targetKcal || 2000));
            const isToday = cell.date === todayStr;
            const pct = hasData ? Math.min(100, Math.max(8, log!.pct)) : 0;
            const ringColor = isOver ? '#E11D48' : '#2563EB';
            const ringBg = hasData
              ? `conic-gradient(${ringColor} ${pct}%, #E5E7EB ${pct}% 100%)`
              : 'transparent';

            return (
              <button
                key={cell.date}
                type="button"
                onClick={() => openCalendarDay(cell.date)}
                className="flex items-center justify-center py-0.5 active:scale-90 transition"
              >
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center"
                  style={{ background: ringBg }}
                >
                  <div
                    className={`w-[26px] h-[26px] rounded-full flex items-center justify-center text-[11px] font-bold tabular-nums leading-none ${
                      isToday
                        ? isOver
                          ? 'bg-rose-600 text-white font-extrabold'
                          : 'bg-cobalt text-white font-extrabold'
                        : hasData
                          ? isOver
                            ? 'bg-white text-rose-600'
                            : 'bg-white text-obsidian'
                          : 'text-slate-400 hover:bg-frost'
                    }`}
                  >
                    {cell.day}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Switchable Graph Card (Bars / Line) + Range Filter (Day / Week / Month) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1 gap-2">
          <div className="inline-flex p-0.5 rounded-full bg-white shadow-xs">
            {(
              [
                { id: 'day', label: 'Day' },
                { id: 'week', label: 'Week' },
                { id: 'month', label: 'Month' }
              ] as const
            ).map(r => (
              <button
                key={r.id}
                onClick={() => setGraphRange(r.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                  graphRange === r.id ? 'bg-cobalt-soft text-cobalt' : 'text-slate-400'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <div className="inline-flex p-0.5 rounded-full bg-white shadow-xs">
            {(
              [
                { id: 'bars', label: 'Bars' },
                { id: 'line', label: 'Line' }
              ] as const
            ).map(opt => (
              <button
                key={opt.id}
                onClick={() => changeGraphStyle(opt.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                  graphStyle === opt.id ? 'bg-cobalt text-white shadow-xs' : 'text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Graph Style 1: Stacked Macro Bars with Y-Axis Side Labels & Gridlines */}
        {graphStyle === 'bars' && (() => {
          const barTicks = [
            Math.round(maxSeriesVal),
            Math.round(maxSeriesVal * 0.66),
            Math.round(maxSeriesVal * 0.33),
            0
          ];
          return (
            <div className="ios-fade-up segment-card p-5 space-y-3.5">
              <div className="flex items-baseline justify-between">
                <div>
                  <div className="text-[11px] font-semibold text-slate-400">Calories Consumed</div>
                  <div className="text-[22px] font-extrabold text-obsidian tabular-nums">
                    {compactKcal(sevenSeries.reduce((s, d) => s + d.kcal, 0))}{' '}
                    <span className="text-xs font-semibold text-slate-400">
                      {graphRange === 'day'
                        ? 'kcal today'
                        : graphRange === 'month'
                          ? 'kcal total (4 wks)'
                          : 'kcal (7d)'}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                  Goal{' '}
                  {graphRange === 'month'
                    ? `${((profile.targetKcal || 2000) * 7).toLocaleString()}/wk`
                    : (profile.targetKcal || 2000).toLocaleString()}
                </span>
              </div>

              <div className="flex gap-2 items-stretch pt-2">
                {/* Y-Axis Labels */}
                <div className="flex flex-col justify-between text-right text-[9.5px] font-semibold text-slate-400 tabular-nums pb-5 pr-1 shrink-0 w-9">
                  {barTicks.map((t, i) => (
                    <span key={i}>{compactKcal(t)}</span>
                  ))}
                </div>

                {/* Chart Grid & Bars */}
                <div className="relative flex-1 h-40">
                  {/* Horizontal Gridlines */}
                  <div className="absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between pointer-events-none">
                    {[0, 1, 2, 3].map(i => (
                      <div key={i} className="w-full border-t border-slate-100" />
                    ))}
                  </div>

                  <div className="relative h-full flex items-end justify-between gap-1.5 pb-5">
                    {sevenSeries.map(d => {
                      const totalPct =
                        d.kcal > 0 ? Math.min(100, Math.max(8, (d.kcal / maxSeriesVal) * 100)) : 0;
                      const label = d.label;
                      return (
                        <div key={d.date} className="flex-1 flex flex-col items-center justify-end h-full">
                          <div className="flex-1 w-full flex flex-col items-center justify-end">
                            {totalPct > 0 ? (
                              <div
                                className="w-full max-w-[24px] rounded-t-md overflow-hidden flex flex-col justify-end transition-all duration-500"
                                style={{ height: `${totalPct}%` }}
                              >
                                <div className="w-full bg-orange-400" style={{ height: '25%' }} />
                                <div className="w-full bg-yellow-400" style={{ height: '42%' }} />
                                <div className="w-full bg-emerald-500" style={{ height: '33%' }} />
                              </div>
                            ) : (
                              <div className="w-full max-w-[24px] h-0.5 rounded-full bg-slate-200" />
                            )}
                          </div>
                          <span className="absolute bottom-0 text-[10px] font-semibold text-slate-400">
                            {label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-center gap-4 text-[11px] font-semibold text-slate-500">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Protein
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" /> Carbs
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-400" /> Fat
                </span>
              </div>

              {graphRange === 'month' && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  {sevenSeries.map(w => (
                    <div
                      key={w.date}
                      className="flex items-center justify-between text-[11px] px-2 py-1.5 rounded-xl bg-frost tabular-nums"
                    >
                      <span className="font-bold text-obsidian">
                        {w.label}
                        <span className="ml-1.5 font-medium text-slate-400">
                          {w.mealCount}d logged
                        </span>
                      </span>
                      <span className="font-extrabold text-cobalt">
                        {w.kcal.toLocaleString()} kcal
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* Graph Style 2: Nutricio Blue 7-Day Calorie Line Card with Y-Axis Side Labels */}
        {graphStyle === 'line' && (() => {
          const lineTicks = [
            Math.round(lineMax),
            Math.round(lineMax * 0.66),
            Math.round(lineMax * 0.33),
            0
          ];
          return (
            <div className="ios-fade-up hero-obsidian-card p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <Flame className="w-5 h-5 text-white" />
                  <div>
                    <div className="text-[15px] font-extrabold text-white leading-tight">
                      {graphRange === 'day'
                        ? "Today's Intake"
                        : graphRange === 'month'
                          ? 'Monthly Intake'
                          : '7-Day Intake'}
                    </div>
                    <div className="text-[11px] text-white/75 font-medium tabular-nums">
                      Goal: {lineTarget.toLocaleString()} kcal/day
                    </div>
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-lg font-extrabold text-white leading-tight">
                    {lineAvg7d.toLocaleString()}
                    <span className="text-[11px] font-semibold text-white/75 ml-0.5">avg</span>
                  </div>
                  <div className="text-[10px] font-semibold text-white/75">
                    {lineTotal7d.toLocaleString()} kcal total
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-white/20 flex gap-2 items-stretch">
                {/* Y-Axis Labels on Left */}
                <div className="flex flex-col justify-between text-right text-[9.5px] font-semibold text-white/70 tabular-nums pb-5 pr-0.5 shrink-0 w-9">
                  {lineTicks.map((t, i) => (
                    <span key={i}>{compactKcal(t)}</span>
                  ))}
                </div>

                <div className="flex-1">
                  <svg viewBox={`0 0 ${lineW} ${lineH}`} className="w-full h-28 overflow-visible">
                    <defs>
                      <linearGradient id="kryoLineArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    {/* Subtle horizontal gridlines */}
                    {[0.12, 0.42, 0.72, 0.92].map((frac, i) => (
                      <line
                        key={i}
                        x1="8"
                        x2={lineW - 8}
                        y1={lineH * frac}
                        y2={lineH * frac}
                        stroke="rgba(255,255,255,0.16)"
                        strokeWidth="1"
                      />
                    ))}
                    {/* Dashed goal line */}
                    <line
                      x1="8"
                      x2={lineW - 8}
                      y1={targetY}
                      y2={targetY}
                      stroke="rgba(255,255,255,0.48)"
                      strokeWidth="1.2"
                      strokeDasharray="4 4"
                    />
                    {areaPath && <path d={areaPath} fill="url(#kryoLineArea)" />}
                    {linePath && (
                      <path
                        d={linePath}
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    {linePoints.map(p => (
                      <g key={p.date}>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r="4"
                          fill="#2563EB"
                          stroke="#FFFFFF"
                          strokeWidth="2.2"
                        />
                      </g>
                    ))}
                  </svg>
                  <div className="flex justify-between text-[10px] font-bold text-white/80 px-2 pt-0.5">
                    {linePoints.map(p => (
                      <span key={p.date}>{p.label}</span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Clean MacroFactor / Calorio-Inspired Weight Card (no Trend clutter) */}
      <div className="ios-fade-up segment-card p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cobalt-soft text-cobalt flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-scales text-xl" />
            </div>
            <div>
              <div className="text-[14px] font-extrabold text-obsidian leading-tight">Weight</div>
              <div className="text-[10.5px] font-medium text-slate-400">
                {diffKg === 0
                  ? 'Goal reached!'
                  : `${diffDisplay} ${diffKg > 0 ? 'to lose' : 'to gain'}`}
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-cobalt-soft text-cobalt text-[11px] font-extrabold tabular-nums">
            {fmtWeight(currentKg)} {weightUnit}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 tabular-nums">
          <div className="p-3 rounded-2xl bg-frost">
            <div className="text-[10px] font-semibold text-slate-400">Current</div>
            <div className="text-[18px] font-extrabold text-obsidian leading-tight mt-0.5">
              {fmtWeight(currentKg)}{' '}
              <span className="text-[11px] font-semibold text-slate-400">{weightUnit}</span>
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-cobalt-soft/80">
            <div className="text-[10px] font-semibold text-cobalt/80">Goal</div>
            <div className="text-[18px] font-extrabold text-cobalt leading-tight mt-0.5">
              {fmtWeight(profile.targetWeightKg)}{' '}
              <span className="text-[11px] font-semibold text-cobalt/70">{weightUnit}</span>
            </div>
          </div>
        </div>

        {/* Weight Progress Line Graph with Y-Axis Side Labels */}
        {(() => {
          const wMinRaw = Math.min(currentKg, profile.targetWeightKg);
          const wMaxRaw = Math.max(currentKg, profile.targetWeightKg);
          const pad = Math.max(1, (wMaxRaw - wMinRaw) * 0.25);
          const wMin = wMinRaw - pad;
          const wMax = wMaxRaw + pad;
          const toUnit = (kg: number) => (isImperial ? kg * 2.20462 : kg);
          const wTicks = [wMax, (wMax + wMin) / 2, wMin];
          const rawVals = [
            currentKg,
            currentKg,
            currentKg,
            currentKg
          ];
          const gw = 260;
          const gh = 112;
          const pts = rawVals.map((val, i) => {
            const x = 10 + (i / (rawVals.length - 1)) * (gw - 20);
            const norm = (val - wMin) / Math.max(0.1, wMax - wMin);
            const y = gh - 10 - norm * (gh - 20);
            return { x, y };
          });
          const goalNorm = (profile.targetWeightKg - wMin) / Math.max(0.1, wMax - wMin);
          const goalY = gh - 10 - goalNorm * (gh - 20);
          const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
          return (
            <div className="flex gap-2 items-stretch pt-1">
              <div className="flex flex-col justify-between text-right text-[9.5px] font-semibold text-slate-400 tabular-nums w-9 shrink-0">
                {wTicks.map((t, i) => (
                  <span key={i}>{toUnit(t).toFixed(0)}</span>
                ))}
              </div>
              <div className="flex-1">
                <svg viewBox={`0 0 ${gw} ${gh}`} className="w-full h-[116px] overflow-visible">
                  {[10, gh / 2, gh - 10].map((y, i) => (
                    <line
                      key={i}
                      x1="0"
                      x2={gw}
                      y1={y}
                      y2={y}
                      stroke="rgba(148,163,184,0.22)"
                      strokeWidth="1"
                    />
                  ))}
                  {/* Dashed Goal Line */}
                  <line
                    x1="0"
                    x2={gw}
                    y1={goalY}
                    y2={goalY}
                    stroke="#2563EB"
                    strokeOpacity="0.45"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                  />
                  <path d={path} fill="none" stroke="#F97316" strokeWidth="2.4" strokeLinecap="round" />
                  {pts.map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r="3.5" fill="#F97316" stroke="#FFFFFF" strokeWidth="1.8" />
                  ))}
                </svg>
                <div className="flex items-center justify-between text-[9.5px] font-semibold text-slate-400 pt-1">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-0.5 rounded-full bg-orange-500 inline-block" /> Weight ({weightUnit})
                  </span>
                  <span className="inline-flex items-center gap-1 text-cobalt">
                    <span className="w-2.5 h-0.5 border-t border-dashed border-cobalt inline-block" /> Goal
                  </span>
                </div>
              </div>
            </div>
          );
        })()}

        <form
          onSubmit={e => {
            e.preventDefault();
            handleWeighIn();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            inputMode="decimal"
            value={weighInInput}
            onChange={e => setWeighInInput(e.target.value)}
            placeholder={`Log weight (${weightUnit})`}
            className="flex-1 px-4 py-2.5 rounded-full bg-frost text-xs font-semibold text-obsidian tabular-nums focus:outline-none focus:ring-2 focus:ring-cobalt/25"
          />
          <button
            type="submit"
            disabled={loggingWeight || !weighInInput.trim()}
            className="px-5 py-2.5 rounded-full bg-cobalt text-white text-xs font-bold shadow-sm active:scale-95 transition disabled:opacity-45 shrink-0"
          >
            {loggingWeight ? '...' : 'Log'}
          </button>
        </form>
      </div>

      {/* Calendar Day Summary Modal (Portaled so it ALWAYS centers on screen) */}
      {selectedDay &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-obsidian/45 backdrop-blur-sm"
            onClick={() => setSelectedDay(null)}
          >
            <div
              onClick={e => e.stopPropagation()}
              className="ios-fade-up w-full max-w-[368px] max-h-[80dvh] bg-white rounded-[28px] overflow-hidden flex flex-col shadow-2xl"
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between shrink-0">
                <h3 className="text-[15px] font-extrabold text-obsidian">
                  {new Date(`${selectedDay.date}T12:00:00`).toLocaleDateString('en-US', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric'
                  })}
                </h3>
                <button
                  onClick={() => setSelectedDay(null)}
                  className="w-7 h-7 rounded-full bg-frost text-slate-500 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto phone-scroll">
                {(() => {
                  const isOver = selectedDay.totals.kcal > selectedDay.targets.kcal;
                  const pct = Math.round(
                    (selectedDay.totals.kcal / Math.max(1, selectedDay.targets.kcal)) * 100
                  );
                  const overBy = Math.round(selectedDay.totals.kcal - selectedDay.targets.kcal);
                  return (
                    <div
                      className={`px-4 py-3 rounded-[20px] flex items-center justify-between ${
                        isOver ? 'hero-over-card' : 'hero-obsidian-card'
                      }`}
                    >
                      <div>
                        <div className="text-[10px] font-semibold text-white/80">
                          {isOver ? `Over limit (+${overBy} kcal)` : 'Calories Logged'}
                        </div>
                        <div className="text-2xl font-extrabold text-white tabular-nums leading-tight mt-0.5">
                          {selectedDay.totals.kcal.toLocaleString()}{' '}
                          <span className="text-xs font-semibold text-white/80">kcal</span>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-white/20 text-white text-[11px] font-bold tabular-nums">
                        {pct}%
                      </span>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
                  <div className="py-1.5 rounded-xl bg-emerald-50">
                    <div className="text-[9.5px] font-semibold text-emerald-600">Protein</div>
                    <div className="text-xs font-extrabold text-emerald-700">
                      {Math.round(selectedDay.totals.protein)}g
                    </div>
                  </div>
                  <div className="py-1.5 rounded-xl bg-yellow-50">
                    <div className="text-[9.5px] font-semibold text-yellow-600">Carbs</div>
                    <div className="text-xs font-extrabold text-yellow-700">
                      {Math.round(selectedDay.totals.carbs)}g
                    </div>
                  </div>
                  <div className="py-1.5 rounded-xl bg-orange-50">
                    <div className="text-[9.5px] font-semibold text-orange-600">Fat</div>
                    <div className="text-xs font-extrabold text-orange-700">
                      {Math.round(selectedDay.totals.fat)}g
                    </div>
                  </div>
                </div>

                {selectedDay.meals.length === 0 ? (
                  <div className="py-4 text-center text-xs font-semibold text-slate-400">
                    No meals logged on this day.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedDay.meals.map(m => {
                      const isEditing = editingMeal?.id === m.id;
                      return (
                        <div key={m.id} className="p-2.5 rounded-2xl bg-frost space-y-2 text-xs">
                          {isEditing ? (
                            <div className="space-y-2">
                              <input
                                type="text"
                                value={editDraft.name}
                                onChange={e => setEditDraft(prev => ({ ...prev, name: e.target.value }))}
                                className="w-full px-3 py-2 rounded-xl bg-white font-bold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                              />
                              <div className="grid grid-cols-2 gap-1.5 tabular-nums">
                                <label className="block space-y-0.5">
                                  <span className="text-[9.5px] font-bold text-slate-400 px-1">
                                    Grams · auto
                                  </span>
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={editDraft.grams}
                                    onChange={e => handleEditDayGrams(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-xl bg-white font-bold text-obsidian focus:outline-none"
                                  />
                                </label>
                                <label className="block space-y-0.5">
                                  <span className="text-[9.5px] font-bold text-orange-600 px-1">
                                    Calories
                                  </span>
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={editDraft.kcal}
                                    onChange={e => setEditDraft(prev => ({ ...prev, kcal: e.target.value }))}
                                    className="w-full px-2.5 py-1.5 rounded-xl bg-orange-50 font-bold text-orange-700 focus:outline-none"
                                  />
                                </label>
                              </div>
                              <div className="grid grid-cols-3 gap-1.5 tabular-nums">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={editDraft.p}
                                  onChange={e => setEditDraft(prev => ({ ...prev, p: e.target.value }))}
                                  placeholder="P"
                                  aria-label="Protein grams"
                                  className="px-2 py-1.5 rounded-xl bg-emerald-50 font-bold text-emerald-700 text-center focus:outline-none"
                                />
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={editDraft.c}
                                  onChange={e => setEditDraft(prev => ({ ...prev, c: e.target.value }))}
                                  placeholder="C"
                                  aria-label="Carbs grams"
                                  className="px-2 py-1.5 rounded-xl bg-yellow-50 font-bold text-yellow-700 text-center focus:outline-none"
                                />
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={editDraft.f}
                                  onChange={e => setEditDraft(prev => ({ ...prev, f: e.target.value }))}
                                  placeholder="F"
                                  aria-label="Fat grams"
                                  className="px-2 py-1.5 rounded-xl bg-orange-50 font-bold text-orange-700 text-center focus:outline-none"
                                />
                              </div>
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingMeal(null)}
                                  className="px-3 py-1.5 rounded-full bg-white text-slate-600 text-[11px] font-bold active:scale-95 transition"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={savingEdit}
                                  onClick={saveEditDayMeal}
                                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-cobalt text-white text-[11px] font-bold active:scale-95 transition disabled:opacity-50"
                                >
                                  <Check className="w-3 h-3 stroke-[2.5]" />
                                  <span>{savingEdit ? 'Saving...' : 'Save'}</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <FoodBadge art={m.art} name={m.name} sizeClass="w-9 h-9" iconSize="text-lg" />
                                <div className="min-w-0 flex-1">
                                  <div className="font-bold text-obsidian truncate">{m.name}</div>
                                  <div className="text-[10px] text-slate-400 tabular-nums">
                                    {m.time} · {m.grams}g · <span className="font-bold text-obsidian">{m.kcal} kcal</span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => startEditDayMeal(m)}
                                  aria-label="Edit meal"
                                  className="w-7 h-7 rounded-lg bg-white text-slate-600 flex items-center justify-center shadow-xs active:scale-90 transition"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingMealId === m.id}
                                  onClick={() => deleteDayMeal(m.id)}
                                  aria-label="Delete meal"
                                  className="w-7 h-7 rounded-lg bg-rose-50 text-rose-500 flex items-center justify-center active:scale-90 transition disabled:opacity-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {onOpenAddForDate && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedDay.date;
                      setSelectedDay(null);
                      onOpenAddForDate(target);
                    }}
                    className="w-full py-2.5 mt-1 rounded-full bg-cobalt text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Add Meal to this Day</span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
