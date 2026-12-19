import { useEffect, useState } from 'react';
import { kryoApi } from '../api/client';
import type { ExpenditureAnalytics, UserProfile } from '../types';
import { FoodBadge } from './FoodBadge';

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
      onToast(`Strategy set to ${goal}`);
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

  return (
    <div className="p-4 pb-6 space-y-4 bg-frost min-h-full">
      <div className="flex items-center justify-between pt-0.5">
        <div className="flex items-center gap-2.5">
          <FoodBadge art="ph-trend-up" sizeClass="w-10 h-10" iconSize="text-xl" />
          <h2 className="text-[24px] font-extrabold tracking-tight text-obsidian leading-none">
            Statistics
          </h2>
        </div>
        <span className="px-3 py-1 rounded-full bg-white shadow-xs text-[11px] font-bold text-slate-500">
          30 Days
        </span>
      </div>

      {/* Goal Rate Selector */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-white shadow-xs">
        {GOALS.map(goal => (
          <button
            key={goal}
            onClick={() => handleSelectGoal(goal)}
            className={`py-2 px-1 rounded-xl text-[10.5px] font-bold transition ${
              selectedGoal === goal
                ? 'bg-cobalt text-white shadow-xs'
                : 'text-slate-500 hover:text-obsidian'
            }`}
          >
            {goal.replace(' (-0.5 kg/wk)', '')}
          </button>
        ))}
      </div>

      {/* Expenditure Chart Card */}
      <div className="ios-fade-up segment-card p-5 space-y-3">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-400">Daily Expenditure</div>
            <div className="text-[28px] font-extrabold text-obsidian mt-0.5 tabular-nums leading-tight">
              {(analytics?.tdeeKcal ?? 2540).toLocaleString()}{' '}
              <span className="text-xs font-medium text-slate-400">kcal</span>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-600 text-xs font-bold tabular-nums">
            +{analytics?.tdeeDelta ?? 65} kcal
          </span>
        </div>

        <div className="grid grid-cols-4 gap-3 pt-2 items-end h-28 pb-1">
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
                    ? 'bg-gradient-to-t from-cobalt to-cobalt-ice shadow-sm'
                    : 'bg-cobalt-tint'
                }`}
                style={{ height: `${b.pct}%` }}
              />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-3 text-center text-[11px] font-semibold text-slate-400">
          {weeklyBars.map(b => (
            <span key={b.day}>{b.day}</span>
          ))}
        </div>
      </div>

      {/* Weight Trend Card */}
      <div className="ios-fade-up segment-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-slate-400">Trend Weight</div>
            <div className="text-2xl font-extrabold text-obsidian mt-0.5 tabular-nums">
              {fmtWeight(analytics?.trendWeightKg ?? profile.weightKg)} {weightUnit}
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-frost text-xs font-bold text-slate-600 tabular-nums">
            Scale {fmtWeight(analytics?.scaleWeightKg ?? profile.weightKg)} {weightUnit}
          </span>
        </div>

        <div className="px-3.5 py-2.5 rounded-2xl bg-cobalt-soft flex items-center justify-between text-xs">
          <span className="text-slate-600 font-medium">Recommended Intake</span>
          <span className="font-bold text-cobalt tabular-nums">
            {(analytics?.recommendedDailyKcal ?? profile.targetKcal).toLocaleString()} kcal
          </span>
        </div>

        <div className="flex gap-2 pt-1">
          <input
            type="number"
            step="0.1"
            value={weighInInput}
            onChange={e => setWeighInInput(e.target.value)}
            placeholder={`Weigh-in (${weightUnit})...`}
            className="flex-1 px-4 py-2.5 rounded-full bg-frost text-xs font-semibold text-obsidian tabular-nums focus:outline-none focus:ring-2 focus:ring-cobalt/25"
          />
          <button
            onClick={handleWeighIn}
            className="px-4 py-2.5 rounded-full bg-obsidian text-white text-xs font-bold active:scale-95 transition"
          >
            Log
          </button>
        </div>
      </div>

      {/* Weekly Check-In Card */}
      <div className="ios-fade-up hero-obsidian-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-white/20 text-white font-bold">
            Weekly Check-In
          </span>
          <span className="text-xs text-white/75 font-medium">
            {analytics?.checkIn.date ?? 'Dec 14'}
          </span>
        </div>
        <p className="text-xs text-white/90 leading-relaxed">
          Expenditure climbed{' '}
          <strong className="text-white">+{analytics?.checkIn.deltaKcal ?? 65} kcal/day</strong>.
          Add{' '}
          <strong className="text-white">+{analytics?.checkIn.carbsDeltaGrams ?? 16}g carbs</strong>{' '}
          to stay aligned with <strong className="text-white">{selectedGoal}</strong>.
        </p>
        <button
          disabled={savingCheckIn}
          onClick={handleApplyCheckIn}
          className="w-full py-3 rounded-full bg-white text-cobalt font-extrabold text-xs active:scale-95 transition shadow-sm"
        >
          {savingCheckIn ? 'Updating...' : 'Apply Adjustment'}
        </button>
      </div>
    </div>
  );
}
