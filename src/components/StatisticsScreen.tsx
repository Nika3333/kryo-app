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
  const [selectedGoal, setSelectedGoal] = useState<string>(profile.goalStrategy || 'Cut (-0.5 kg/wk)');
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
      onToast(`Logged weigh-in (${raw.toFixed(1)} ${weightUnit})`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to log weight');
    }
  }

  async function handleApplyCheckIn() {
    setSavingCheckIn(true);
    try {
      await kryoApi.applyCheckIn(selectedGoal);
      await onApplyCheckInSuccess();
      onToast('Macro targets updated (+65 kcal)');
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
    <div className="p-4 pb-8 space-y-4 bg-frost min-h-full">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <FoodBadge art="ph-trend-up" sizeClass="w-11 h-11" iconSize="text-xl" />
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-cobalt font-bold">
              Statistics
            </span>
            <h2 className="text-xl font-extrabold tracking-tight text-obsidian">Adaptive TDEE</h2>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-obsidian text-white font-mono text-[11px] font-bold">
          30D WINDOW
        </span>
      </div>

      {/* Goal Rate Selector Pill Strip */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-white border-[1.5px] border-slate-200">
        {GOALS.map(goal => (
          <button
            key={goal}
            onClick={() => handleSelectGoal(goal)}
            className={`py-1.5 px-1 rounded-xl text-[10px] font-bold transition ${
              selectedGoal === goal
                ? 'bg-obsidian text-white'
                : 'text-slate-500 hover:text-obsidian'
            }`}
          >
            {goal}
          </button>
        ))}
      </div>

      {/* ZONE A: DYNAMIC COBALT/CYAN EXPENDITURE TELEMETRY */}
      <div className="segment-card p-4 space-y-3">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-[11px] font-mono font-semibold text-slate-400">
              TRUE DAILY EXPENDITURE
            </div>
            <div className="text-2xl font-extrabold font-mono text-obsidian mt-0.5">
              {(analytics?.tdeeKcal ?? 2540).toLocaleString()}{' '}
              <span className="text-xs font-normal text-slate-500">kcal/day</span>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-cobalt-tint text-cobalt font-mono text-[11px] font-bold">
            +{analytics?.tdeeDelta ?? 65} kcal
          </span>
        </div>

        <div className="grid grid-cols-4 gap-3 pt-2 items-end h-28 border-b border-slate-200 pb-2">
          {weeklyBars.map((b, i) => (
            <div key={b.day} className="flex flex-col items-center gap-1.5 h-full justify-end">
              <span
                className={`text-[10px] font-mono font-bold ${
                  i === weeklyBars.length - 1 ? 'text-cobalt' : 'text-slate-500'
                }`}
              >
                {b.val}
              </span>
              <div
                className={`w-full rounded-t-xl transition-all ${
                  i === weeklyBars.length - 1
                    ? 'bg-gradient-to-t from-cobalt to-cobalt-ice shadow-sm'
                    : 'bg-cobalt-tint'
                }`}
                style={{ height: `${b.pct}%` }}
              />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-3 text-center text-[10px] font-mono font-bold text-slate-400">
          {weeklyBars.map(b => (
            <span key={b.day}>{b.day}</span>
          ))}
        </div>
      </div>

      {/* ZONE B: WEIGHT TREND SMOOTHING CARD */}
      <div className="segment-card p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] font-mono font-semibold text-slate-400">
              SMOOTHED TREND WEIGHT
            </div>
            <div className="text-xl font-extrabold font-mono text-obsidian mt-0.5">
              {fmtWeight(analytics?.trendWeightKg ?? profile.weightKg)}{' '}
              <span className="text-xs font-normal text-slate-500">
                {weightUnit} ({fmtWeight(analytics?.weightDeltaKg ?? -1.8)} {weightUnit})
              </span>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-frost border border-slate-200 font-mono text-[11px] font-bold text-obsidian">
            Scale: {fmtWeight(analytics?.scaleWeightKg ?? profile.weightKg)} {weightUnit}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-frost border border-slate-200 flex items-center justify-between text-[11px] font-mono">
          <span className="text-slate-500">Recommended Intake:</span>
          <span className="font-bold text-cobalt">
            {(analytics?.recommendedDailyKcal ?? profile.targetKcal).toLocaleString()} kcal/day
          </span>
        </div>

        <div className="flex gap-2 pt-1">
          <input
            type="number"
            step="0.1"
            value={weighInInput}
            onChange={e => setWeighInInput(e.target.value)}
            placeholder={`Log weigh-in (${weightUnit})...`}
            className="flex-1 px-3 py-2 rounded-xl bg-frost border border-slate-200 font-mono text-xs text-obsidian focus:outline-none focus:border-cobalt"
          />
          <button
            onClick={handleWeighIn}
            className="px-3.5 py-2 rounded-xl bg-obsidian text-white text-xs font-bold hover:bg-obsidian-slate transition"
          >
            Log Weight
          </button>
        </div>
      </div>

      {/* ZONE C: WEEKLY CHECK-IN ADJUSTMENT CARD */}
      <div className="hero-obsidian-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-cobalt-ice text-obsidian font-extrabold">
            WEEKLY CHECK-IN
          </span>
          <span className="text-xs font-mono text-slate-400">
            {analytics?.checkIn.date ?? 'Dec 14'}
          </span>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          Your metabolic expenditure climbed{' '}
          <strong className="text-white">+{analytics?.checkIn.deltaKcal ?? 65} kcal/day</strong>.
          Accept{' '}
          <strong className="text-cobalt-ice">
            +{analytics?.checkIn.carbsDeltaGrams ?? 16}g Carbs
          </strong>{' '}
          to maintain your exact <strong className="text-white">{selectedGoal}</strong> trajectory.
        </p>
        <button
          disabled={savingCheckIn}
          onClick={handleApplyCheckIn}
          className="w-full py-3 rounded-xl bg-cobalt text-white font-bold text-xs hover:bg-cobalt-deep transition"
        >
          {savingCheckIn ? 'Updating Targets...' : 'Apply Weekly Adjustment'}
        </button>
      </div>
    </div>
  );
}
