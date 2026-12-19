import { useEffect, useState } from 'react';
import { kryoApi } from '../api/client';
import type { ExpenditureAnalytics, UserProfile } from '../types';

interface StatisticsScreenProps {
  profile: UserProfile;
  onApplyCheckInSuccess: () => Promise<void>;
  onProfileUpdated: (updated: UserProfile) => void;
  onToast: (msg: string) => void;
}

const GOALS = ['Cut (-0.5 kg/wk)', 'Maintain', 'Lean Bulk'] as const;

export function StatisticsScreen({
  profile,
  onApplyCheckInSuccess,
  onProfileUpdated,
  onToast
}: StatisticsScreenProps) {
  const [selectedGoal, setSelectedGoal] = useState<string>(
    profile.goalStrategy || 'Cut (-0.5 kg/wk)'
  );
  const [analytics, setAnalytics] = useState<ExpenditureAnalytics | null>(null);
  const [weighInInput, setWeighInInput] = useState('');
  const [savingCheckIn, setSavingCheckIn] = useState(false);

  const isImperial = profile.units.includes('Imperial');
  const weightUnit = isImperial ? 'lb' : 'kg';
  const fmtWeight = (kg: number) =>
    isImperial ? (kg * 2.20462).toFixed(1) : kg.toFixed(1);

  async function loadAnalytics(goal: string) {
    const res = await kryoApi.getExpenditureAnalytics('30d', goal);
    setAnalytics(res);
  }

  useEffect(() => {
    setSelectedGoal(profile.goalStrategy || 'Cut (-0.5 kg/wk)');
  }, [profile.goalStrategy]);

  useEffect(() => {
    loadAnalytics(selectedGoal).catch(() => {});
  }, [selectedGoal]);

  async function handleSelectGoal(goal: string) {
    setSelectedGoal(goal);
    try {
      const updated = await kryoApi.updateUserProfile({ goalStrategy: goal });
      onProfileUpdated(updated);
      onToast(`Strategy set to ${goal.replace(' (-0.5 kg/wk)', '')}`);
    } catch {
      onToast('Could not save strategy');
    }
  }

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
      await loadAnalytics(selectedGoal);
      await onApplyCheckInSuccess();
      onToast(`Logged ${raw.toFixed(1)} ${weightUnit}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to log weight');
    }
  }

  async function handleApplyCheckIn() {
    setSavingCheckIn(true);
    try {
      await kryoApi.applyCheckIn(selectedGoal);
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

  const shortGoal = (g: string) => {
    if (g.startsWith('Cut')) return 'Cut';
    if (g.startsWith('Lean')) return 'Bulk';
    return 'Maintain';
  };

  return (
    <div className="p-4 pb-8 space-y-4 bg-frost min-h-full">
      {/* Header */}
      <div className="flex items-center justify-between pt-0.5">
        <h2 className="text-[24px] font-extrabold tracking-tight text-obsidian leading-none">
          Statistics
        </h2>
        <span className="px-3 py-1 rounded-full bg-white shadow-xs text-[11px] font-bold text-slate-400">
          30 Days
        </span>
      </div>

      {/* Kalorio-style Goal Toggler */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-white shadow-xs">
        {GOALS.map(goal => (
          <button
            key={goal}
            onClick={() => handleSelectGoal(goal)}
            className={`py-2 px-2 rounded-full text-xs font-bold transition ${
              selectedGoal === goal
                ? 'bg-cobalt text-white shadow-xs'
                : 'text-slate-400 hover:text-obsidian'
            }`}
          >
            {shortGoal(goal)}
          </button>
        ))}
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

      {/* Light Weekly Check-In Card */}
      <div className="ios-fade-up segment-card p-5 space-y-3">
        <div className="flex items-center justify-between">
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
        </div>

        <p className="text-xs text-slate-500 leading-relaxed">
          Expenditure climbed{' '}
          <strong className="text-obsidian">+{analytics?.checkIn.deltaKcal ?? 65} kcal/day</strong>.
          Add{' '}
          <strong className="text-obsidian">+{analytics?.checkIn.carbsDeltaGrams ?? 16}g carbs</strong>{' '}
          to stay aligned with <strong className="text-cobalt">{shortGoal(selectedGoal)}</strong>.
        </p>

        <button
          disabled={savingCheckIn}
          onClick={handleApplyCheckIn}
          className="w-full py-3 rounded-full bg-cobalt-soft text-cobalt font-extrabold text-xs active:scale-95 transition disabled:opacity-60"
        >
          {savingCheckIn ? 'Updating...' : 'Apply Adjustment'}
        </button>
      </div>
    </div>
  );
}
