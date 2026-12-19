import { useEffect, useState } from 'react';
import { kryoApi } from '../api/client';
import type { ExpenditureAnalytics, UserProfile, WeeklyDaySummary } from '../types';

interface StatisticsScreenProps {
  profile: UserProfile;
  weekDays: WeeklyDaySummary[];
  onApplyCheckInSuccess: () => Promise<void>;
  onProfileUpdated: (updated: UserProfile) => void;
  onToast: (msg: string) => void;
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
  onToast
}: StatisticsScreenProps) {
  const [analytics, setAnalytics] = useState<ExpenditureAnalytics | null>(null);
  const [weighInInput, setWeighInInput] = useState('');
  const [savingCheckIn, setSavingCheckIn] = useState(false);

  const activeGoal = profile.goalStrategy || 'Cut (-0.5 kg/wk)';
  const isImperial = profile.units.includes('Imperial');
  const weightUnit = isImperial ? 'lb' : 'kg';
  const fmtWeight = (kg: number) =>
    isImperial ? (kg * 2.20462).toFixed(1) : kg.toFixed(1);

  async function loadAnalytics() {
    const res = await kryoApi.getExpenditureAnalytics('30d', activeGoal);
    setAnalytics(res);
  }

  useEffect(() => {
    loadAnalytics().catch(() => {});
  }, [activeGoal]);

  async function handleWeighIn() {
    const raw = parseFloat(weighInInput);
    if (!Number.isFinite(raw) || raw <= 20) {
      onToast(`Enter a valid weight (${weightUnit})`);
      return;
    }
    const kgValue = isImperial ? raw / 2.20462 : raw;
    try {
      await kryoApi.logWeighIn(Math.round(kgValue * 10) / 10);
      setWeighInInput('');
      await loadAnalytics();
      await onApplyCheckInSuccess();
      onToast(`Logged ${raw.toFixed(1)} ${weightUnit}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to log weight');
    }
  }

  async function handleApplyCheckIn() {
    setSavingCheckIn(true);
    try {
      await kryoApi.applyCheckIn(activeGoal);
      await onApplyCheckInSuccess();
      onToast('Targets updated (+65 kcal)');
    } finally {
      setSavingCheckIn(false);
    }
  }

  const weeklyBars = analytics?.weeklyBars || [
    { day: 'W1', date: '', val: 2440, pct: 72 },
    { day: 'W2', date: '', val: 2475, pct: 78 },
    { day: 'W3', date: '', val: 2510, pct: 86 },
    { day: 'W4', date: '', val: 2540, pct: 95 }
  ];

  const loggedDays = weekDays.filter(d => d.kcal > 0);
  const avgKcal = loggedDays.length
    ? Math.round(loggedDays.reduce((s, d) => s + d.kcal, 0) / loggedDays.length)
    : 0;
  const totalWeekKcal = weekDays.reduce((s, d) => s + d.kcal, 0);

  return (
    <div className="p-4 pb-6 space-y-4 bg-frost min-h-full">
      {/* Header */}
      <div className="flex items-center justify-between pt-0.5">
        <h2 className="text-[24px] font-extrabold tracking-tight text-obsidian leading-none">
          Statistics
        </h2>
        <span className="px-3 py-1 rounded-full bg-white border border-slate-900/5 shadow-xs text-[11px] font-bold text-slate-400">
          This Week
        </span>
      </div>

      {/* Kalorio-style 7-Day Calendar Card */}
      <div className="ios-fade-up segment-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-cobalt-soft text-cobalt flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-calendar-dots text-lg" />
            </div>
            <span className="text-sm font-extrabold text-obsidian">Weekly Calendar</span>
          </div>
          <span className="text-[11px] font-bold text-cobalt tabular-nums">
            {loggedDays.length}/7 logged
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1">
          {weekDays.map(day => {
            const dObj = new Date(`${day.date}T12:00:00`);
            const weekday = dObj.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2);
            const hasData = day.mealCount > 0 && day.kcal > 0;
            const pct = hasData ? Math.min(100, Math.max(6, day.pct)) : 0;
            const ringBg = hasData
              ? `conic-gradient(#2563EB ${pct}%, #E5E7EB ${pct}% 100%)`
              : '#E5E7EB';

            return (
              <div key={day.date} className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-semibold text-slate-400">{weekday}</span>
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center"
                  style={{ background: ringBg }}
                >
                  <div className="w-[30px] h-[30px] rounded-full bg-white flex items-center justify-center text-[11px] font-bold tabular-nums text-obsidian">
                    {dObj.getDate()}
                  </div>
                </div>
                <span
                  className={`text-[9px] font-bold tabular-nums leading-none ${
                    hasData ? 'text-cobalt' : 'text-slate-300'
                  }`}
                >
                  {compactKcal(day.kcal)}
                </span>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 tabular-nums">
          <div className="px-3 py-2 rounded-2xl bg-frost flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-400">Avg / day</span>
            <strong className="text-xs font-extrabold text-obsidian">
              {avgKcal.toLocaleString()} kcal
            </strong>
          </div>
          <div className="px-3 py-2 rounded-2xl bg-frost flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-400">7d total</span>
            <strong className="text-xs font-extrabold text-obsidian">
              {compactKcal(totalWeekKcal)} kcal
            </strong>
          </div>
        </div>
      </div>

      {/* Expenditure Chart Card */}
      <div className="ios-fade-up segment-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-fire text-xl" />
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-400">Daily Expenditure</div>
              <div className="text-[24px] font-extrabold text-obsidian tabular-nums leading-tight">
                {(analytics?.tdeeKcal ?? profile.tdeeKcal ?? 2540).toLocaleString()}{' '}
                <span className="text-xs font-semibold text-slate-400">kcal</span>
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-600 text-[11px] font-bold tabular-nums shrink-0">
            +{analytics?.tdeeDelta ?? 65}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-3 pt-1 items-end h-28 pb-1">
          {weeklyBars.map((b, i) => (
            <div key={b.day} className="flex flex-col items-center gap-1.5 h-full justify-end">
              <span
                className={`text-[11px] font-bold tabular-nums ${
                  i === weeklyBars.length - 1 ? 'text-cobalt' : 'text-slate-400'
                }`}
              >
                {b.val}
              </span>
              <div
                className={`w-full rounded-2xl transition-all duration-500 ${
                  i === weeklyBars.length - 1
                    ? 'bg-gradient-to-t from-cobalt to-cyan-400 shadow-sm'
                    : 'bg-cobalt-soft'
                }`}
                style={{ height: `${Math.max(18, b.pct)}%` }}
              />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-3 text-center text-[11px] font-bold text-slate-400">
          {weeklyBars.map(b => (
            <span key={b.day}>{b.day}</span>
          ))}
        </div>
      </div>

      {/* Weight Progress Card */}
      <div className="ios-fade-up segment-card p-5 space-y-3.5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-cobalt-soft text-cobalt flex items-center justify-center shrink-0">
            <i className="ph-duotone ph-scales text-xl" />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-400">Weight Progress</div>
            <div className="text-[15px] font-extrabold text-obsidian leading-tight">
              Track & log weigh-ins
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          <div className="py-2.5 px-1 rounded-2xl bg-frost">
            <div className="text-[10px] font-semibold text-slate-400">Scale</div>
            <div className="text-[13px] font-extrabold text-obsidian mt-0.5">
              {fmtWeight(analytics?.scaleWeightKg ?? profile.weightKg)} {weightUnit}
            </div>
          </div>
          <div className="py-2.5 px-1 rounded-2xl bg-frost">
            <div className="text-[10px] font-semibold text-slate-400">Trend</div>
            <div className="text-[13px] font-extrabold text-obsidian mt-0.5">
              {fmtWeight(analytics?.trendWeightKg ?? profile.weightKg)} {weightUnit}
            </div>
          </div>
          <div className="py-2.5 px-1 rounded-2xl bg-cobalt-soft/80">
            <div className="text-[10px] font-semibold text-cobalt/80">Goal</div>
            <div className="text-[13px] font-extrabold text-cobalt mt-0.5">
              {fmtWeight(profile.targetWeightKg)} {weightUnit}
            </div>
          </div>
        </div>

        <div className="flex gap-2 pt-0.5">
          <input
            type="number"
            step="0.1"
            value={weighInInput}
            onChange={e => setWeighInInput(e.target.value)}
            placeholder={`Log weight (${weightUnit})`}
            className="flex-1 px-4 py-2.5 rounded-full bg-frost text-xs font-semibold text-obsidian tabular-nums focus:outline-none focus:ring-2 focus:ring-cobalt/25"
          />
          <button
            onClick={handleWeighIn}
            className="px-5 py-2.5 rounded-full bg-cobalt text-white text-xs font-bold active:scale-95 transition shadow-xs"
          >
            Log
          </button>
        </div>
      </div>

      {/* Weekly Check-In Card */}
      <div className="ios-fade-up segment-card p-5 space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <i className="ph-duotone ph-sparkle text-lg" />
          </div>
          <div>
            <div className="text-[14px] font-extrabold text-obsidian leading-tight">
              Weekly Check-In
            </div>
            <div className="text-[11px] font-medium text-slate-400">
              {analytics?.checkIn.date ?? 'Dec 14'} ·{' '}
              {(analytics?.recommendedDailyKcal ?? profile.targetKcal).toLocaleString()} kcal/day
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed">
          Expenditure climbed{' '}
          <strong className="text-obsidian">+{analytics?.checkIn.deltaKcal ?? 65} kcal/day</strong>.
          Add{' '}
          <strong className="text-obsidian">+{analytics?.checkIn.carbsDeltaGrams ?? 16}g carbs</strong>{' '}
          to match your latest pace.
        </p>

        <button
          disabled={savingCheckIn}
          onClick={handleApplyCheckIn}
          className="w-full py-3 rounded-full bg-cobalt text-white font-extrabold text-xs active:scale-95 transition disabled:opacity-60 shadow-xs"
        >
          {savingCheckIn ? 'Updating...' : 'Apply Adjustment'}
        </button>
      </div>
    </div>
  );
}
