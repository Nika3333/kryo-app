import { ChevronLeft, ChevronRight, Flame, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { kryoApi } from '../api/client';
import type { DailyLogsResponse, ExpenditureAnalytics, UserProfile, WeeklyDaySummary } from '../types';

interface StatisticsScreenProps {
  profile: UserProfile;
  weekDays: WeeklyDaySummary[];
  onApplyCheckInSuccess: () => Promise<void>;
  onProfileUpdated: (updated: UserProfile) => void;
  onToast: (msg: string) => void;
}

type GraphStyle = 'bars' | 'pills' | 'line';

const GRAPH_STYLE_KEY = 'kryo_stats_graph_style_v1';
const WEEKDAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function readSavedGraphStyle(): GraphStyle {
  try {
    const val = localStorage.getItem(GRAPH_STYLE_KEY);
    if (val === 'bars' || val === 'pills' || val === 'line') return val;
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
  onToast
}: StatisticsScreenProps) {
  const [analytics, setAnalytics] = useState<ExpenditureAnalytics | null>(null);
  const [monthLogs, setMonthLogs] = useState<WeeklyDaySummary[]>(weekDays);
  const [weighInInput, setWeighInInput] = useState('');
  const [loggingWeight, setLoggingWeight] = useState(false);
  const [selectedDay, setSelectedDay] = useState<DailyLogsResponse | null>(null);
  const [loadingDay, setLoadingDay] = useState(false);

  const openCalendarDay = async (dateStr: string) => {
    if (loadingDay) return;
    setLoadingDay(true);
    try {
      const res = await kryoApi.getDailyLogs(dateStr);
      setSelectedDay(res);
    } catch {
      onToast('Could not load that day');
    } finally {
      setLoadingDay(false);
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

  // Build 7-day chart series from weekDays (real data, fallback 0)
  const sevenSeries = weekDays.slice(-7);
  const maxSeriesVal = Math.max(
    profile.targetKcal || 2000,
    ...sevenSeries.map(d => d.kcal || 0),
    ...weeklyBars.map(b => b.val || 0)
  );

  // Weight delta vs goal
  const currentKg = analytics?.scaleWeightKg ?? profile.weightKg;
  const diffKg = Math.round((currentKg - profile.targetWeightKg) * 10) / 10;
  const diffDisplay = isImperial
    ? `${(Math.abs(diffKg) * 2.20462).toFixed(1)} lb`
    : `${Math.abs(diffKg).toFixed(1)} kg`;

  // SVG line chart points using real 7-day calorie intake (never flat dummy TDEE)
  const lineW = 300;
  const lineH = 104;
  const lineSeries = sevenSeries.map(d => {
    const label = new Date(`${d.date}T12:00:00`)
      .toLocaleDateString('en-US', { weekday: 'short' })
      .slice(0, 2);
    return { val: Math.round(d.kcal || 0), label, date: d.date };
  });
  const lineTotal7d = lineSeries.reduce((s, d) => s + d.val, 0);
  const lineAvg7d = lineSeries.length ? Math.round(lineTotal7d / lineSeries.length) : 0;
  const lineTarget = profile.targetKcal || 2000;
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
            const isToday = cell.date === todayStr;
            const pct = hasData ? Math.min(100, Math.max(8, log!.pct)) : 0;
            const ringBg = hasData
              ? `conic-gradient(#2563EB ${pct}%, #E5E7EB ${pct}% 100%)`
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
                    className={`w-[26px] h-[26px] rounded-full flex items-center justify-center text-[11px] font-bold tabular-nums ${
                      isToday
                        ? 'bg-cobalt text-white font-extrabold'
                        : hasData
                          ? 'bg-white text-obsidian'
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

      {/* Switchable Graph Card (Bars / Pills / Line) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-sm font-extrabold text-obsidian">Overview</span>
          <div className="inline-flex p-0.5 rounded-full bg-white shadow-xs">
            {(
              [
                { id: 'bars', label: 'Bars' },
                { id: 'pills', label: 'Pills' },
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

        {/* Graph Style 1: Stacked Macro Bars (Reference Image 5) */}
        {graphStyle === 'bars' && (
          <div className="ios-fade-up segment-card p-5 space-y-4">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="text-[11px] font-semibold text-slate-400">Calories Consumed</div>
                <div className="text-[22px] font-extrabold text-obsidian tabular-nums">
                  {compactKcal(sevenSeries.reduce((s, d) => s + d.kcal, 0))}{' '}
                  <span className="text-xs font-semibold text-slate-400">kcal (7d)</span>
                </div>
              </div>
              <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                TDEE {(analytics?.tdeeKcal ?? profile.tdeeKcal ?? 2540).toLocaleString()}
              </span>
            </div>

            <div className="relative h-36 flex items-end justify-between gap-2 pt-5 border-b border-slate-100 pb-1">
              {sevenSeries.map(d => {
                const totalPct = d.kcal > 0 ? Math.min(100, Math.max(10, (d.kcal / maxSeriesVal) * 100)) : 0;
                const label = new Date(`${d.date}T12:00:00`).toLocaleDateString('en-US', {
                  weekday: 'short'
                }).slice(0, 2);
                return (
                  <div key={d.date} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                    <span className={`text-[9px] font-bold tabular-nums ${d.kcal > 0 ? 'text-obsidian' : 'text-slate-300'}`}>
                      {d.kcal > 0 ? compactKcal(d.kcal) : ''}
                    </span>
                    {totalPct > 0 ? (
                      <div
                        className="w-full max-w-[26px] rounded-t-lg overflow-hidden flex flex-col justify-end transition-all duration-500"
                        style={{ height: `${totalPct}%` }}
                      >
                        <div className="w-full bg-orange-400" style={{ height: '25%' }} />
                        <div className="w-full bg-yellow-400" style={{ height: '42%' }} />
                        <div className="w-full bg-emerald-500" style={{ height: '33%' }} />
                      </div>
                    ) : (
                      <div className="w-full max-w-[26px] h-1 rounded-full bg-slate-100" />
                    )}
                    <span className="text-[10px] font-semibold text-slate-400">{label}</span>
                  </div>
                );
              })}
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
          </div>
        )}

        {/* Graph Style 2: Slim Floating Capsules (Reference Image 3) */}
        {graphStyle === 'pills' && (
          <div className="ios-fade-up segment-card p-5 space-y-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-extrabold text-obsidian">Calories Consumed (kcal)</span>
              <span className="text-[11px] font-bold text-cobalt tabular-nums">7 Days</span>
            </div>

            <div className="relative h-36 flex items-end justify-between gap-2.5 border-b border-slate-100 pb-2 pt-5 px-1">
              {sevenSeries.map(d => {
                const totalPct = d.kcal > 0 ? Math.min(100, Math.max(14, (d.kcal / maxSeriesVal) * 100)) : 0;
                const label = new Date(`${d.date}T12:00:00`).toLocaleDateString('en-US', {
                  weekday: 'short'
                }).slice(0, 2);
                return (
                  <div key={d.date} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                    <span className={`text-[9px] font-bold tabular-nums ${d.kcal > 0 ? 'text-obsidian' : 'text-slate-300'}`}>
                      {d.kcal > 0 ? compactKcal(d.kcal) : ''}
                    </span>
                    {totalPct > 0 ? (
                      <div
                        className="w-2.5 flex flex-col gap-0.5 justify-end transition-all duration-500"
                        style={{ height: `${totalPct}%` }}
                      >
                        <div className="w-full rounded-full bg-orange-400" style={{ height: '25%' }} />
                        <div className="w-full rounded-full bg-yellow-400" style={{ height: '42%' }} />
                        <div className="w-full rounded-full bg-emerald-400" style={{ height: '33%' }} />
                      </div>
                    ) : (
                      <div className="w-2 h-2 rounded-full bg-slate-200" />
                    )}
                    <span className="text-[10px] font-semibold text-slate-400">{label}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-center gap-4 text-[11px] font-semibold text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-1 rounded-full bg-emerald-400" /> Protein
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-1 rounded-full bg-yellow-400" /> Carbs
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-1 rounded-full bg-orange-400" /> Fat
              </span>
            </div>
          </div>
        )}

        {/* Graph Style 3: Nutricio Blue 7-Day Calorie Line Card */}
        {graphStyle === 'line' && (
          <div className="ios-fade-up hero-obsidian-card p-5 space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Flame className="w-5 h-5 text-white" />
                <div>
                  <div className="text-[15px] font-extrabold text-white leading-tight">
                    7-Day Intake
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

            <div className="pt-2 border-t border-white/20">
              <svg viewBox={`0 0 ${lineW} ${lineH}`} className="w-full h-28 overflow-visible">
                <defs>
                  <linearGradient id="kryoLineArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.30" />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {/* Dashed goal line */}
                <line
                  x1="10"
                  x2={lineW - 10}
                  y1={targetY}
                  y2={targetY}
                  stroke="rgba(255,255,255,0.35)"
                  strokeWidth="1"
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
                    <text
                      x={p.x}
                      y={Math.max(11, p.y - 9)}
                      textAnchor="middle"
                      fill="rgba(255,255,255,0.92)"
                      fontSize="9"
                      fontWeight="700"
                    >
                      {p.val > 0 ? compactKcal(p.val) : '0'}
                    </text>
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
        )}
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

      {/* Calendar Day Summary Modal */}
      {selectedDay && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-obsidian/40 backdrop-blur-sm"
          onClick={() => setSelectedDay(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="ios-fade-up w-full max-w-[360px] max-h-[76dvh] bg-white rounded-[28px] overflow-hidden flex flex-col shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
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
              <div className="hero-obsidian-card px-4 py-3 rounded-[20px] flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-semibold text-white/75">Calories Logged</div>
                  <div className="text-2xl font-extrabold text-white tabular-nums leading-tight mt-0.5">
                    {selectedDay.totals.kcal.toLocaleString()}{' '}
                    <span className="text-xs font-semibold text-white/75">kcal</span>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/20 text-white text-[11px] font-bold tabular-nums">
                  {Math.min(100, Math.round((selectedDay.totals.kcal / Math.max(1, selectedDay.targets.kcal)) * 100))}%
                </span>
              </div>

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
                  {selectedDay.meals.map(m => (
                    <div
                      key={m.id}
                      className="p-2.5 rounded-2xl bg-frost flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-obsidian truncate">{m.name}</div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {m.time} · {m.grams}g
                        </div>
                      </div>
                      <span className="font-extrabold text-obsidian tabular-nums shrink-0">
                        {m.kcal} kcal
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
