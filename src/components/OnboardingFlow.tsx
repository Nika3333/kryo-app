import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useState } from 'react';
import { kryoApi } from '../api/client';
import type { UserProfile } from '../types';

interface OnboardingFlowProps {
  profile: UserProfile;
  onComplete: (updated: UserProfile) => void;
}

const GOAL_OPTIONS = [
  {
    id: 'Cut (-0.5 kg/wk)',
    title: 'Lose Weight',
    desc: 'Steady fat loss with high protein',
    icon: 'ph-fire',
    tone: 'bg-orange-50 text-orange-500',
    offset: -450
  },
  {
    id: 'Maintain',
    title: 'Maintain Weight',
    desc: 'Balance energy and feel your best',
    icon: 'ph-scales',
    tone: 'bg-emerald-50 text-emerald-600',
    offset: 0
  },
  {
    id: 'Lean Bulk',
    title: 'Build Muscle',
    desc: 'Lean surplus for strength & growth',
    icon: 'ph-barbell',
    tone: 'bg-blue-50 text-cobalt',
    offset: 280
  }
] as const;

const ACTIVITY_OPTIONS = [
  { id: 'Sedentary (desk job)', title: 'Sedentary', desc: 'Little or no exercise', mult: 1.2 },
  { id: 'Lightly Active (1-3x/wk)', title: 'Lightly Active', desc: '1–3 workouts / week', mult: 1.375 },
  { id: 'Moderately Active (4-5x/wk)', title: 'Moderately Active', desc: '4–5 workouts / week', mult: 1.55 },
  { id: 'Very Active (6-7x/wk)', title: 'Very Active', desc: 'Daily intense training', mult: 1.725 }
] as const;

function calcAgeFromDob(dobStr: string): number {
  const dob = new Date(`${dobStr}T12:00:00Z`);
  if (Number.isNaN(dob.getTime())) return 25;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) age -= 1;
  return Math.max(12, Math.min(100, age));
}

function RulerTicks({ count = 21 }: { count?: number }) {
  return (
    <div className="flex items-end justify-between px-1.5 pointer-events-none select-none mt-1">
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className={`w-[1.5px] rounded-full ${
            i % 5 === 0 ? 'h-4 bg-slate-400/70' : 'h-2 bg-slate-300/60'
          }`}
        />
      ))}
    </div>
  );
}

export function OnboardingFlow({ profile, onComplete }: OnboardingFlowProps) {
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState<string>(profile.goalStrategy || 'Cut (-0.5 kg/wk)');
  const [birthDate, setBirthDate] = useState(profile.birthDate || '1998-06-15');
  const [heightCm, setHeightCm] = useState(Math.round(profile.heightCm || 175));
  const [weightKg, setWeightKg] = useState(Math.round((profile.weightKg || 75) * 2) / 2);
  const [targetWeightKg, setTargetWeightKg] = useState(
    Math.round((profile.targetWeightKg || 72) * 2) / 2
  );
  const [activityLevel, setActivityLevel] = useState(
    profile.activityLevel || 'Moderately Active (4-5x/wk)'
  );
  const [units, setUnits] = useState<'Metric (kg / g)' | 'Imperial (lb / oz)'>(
    profile.units.includes('Imperial') ? 'Imperial (lb / oz)' : 'Metric (kg / g)'
  );
  const [saving, setSaving] = useState(false);

  const isImperial = units.includes('Imperial');
  const age = calcAgeFromDob(birthDate);

  const fmtHeight = (cm: number) => {
    if (!isImperial) return `${cm}`;
    const totalIn = Math.round(cm / 2.54);
    return `${Math.floor(totalIn / 12)}'${totalIn % 12}"`;
  };
  const fmtWeight = (kg: number) =>
    isImperial ? (kg * 2.20462).toFixed(1) : kg.toFixed(1);

  // Mifflin-St Jeor neutral estimate + selected activity/goal
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
  const actMult = ACTIVITY_OPTIONS.find(a => a.id === activityLevel)?.mult ?? 1.55;
  const tdeeKcal = Math.round(bmr * actMult);
  const goalOffset = GOAL_OPTIONS.find(g => g.id === goal)?.offset ?? 0;
  const targetKcal = Math.max(1200, Math.round((tdeeKcal + goalOffset) / 10) * 10);
  const targetProtein = Math.round(Math.max(weightKg * 1.9, (targetKcal * 0.28) / 4));
  const targetFat = Math.round((targetKcal * 0.25) / 9);
  const targetCarbs = Math.max(
    40,
    Math.round((targetKcal - targetProtein * 4 - targetFat * 9) / 4)
  );

  const totalSteps = 6;
  const progressPct = Math.round(((step + 1) / totalSteps) * 100);

  async function finish(skip = false) {
    setSaving(true);
    try {
      const payload = skip
        ? { onboardingDone: true }
        : {
            goalStrategy: goal,
            birthDate,
            age,
            heightCm,
            weightKg,
            targetWeightKg,
            activityLevel,
            units,
            tdeeKcal,
            targetKcal,
            targetProtein,
            targetCarbs,
            targetFat,
            onboardingDone: true
          };
      const updated = await kryoApi.updateUserProfile(payload);
      onComplete(updated);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-[100dvh] flex flex-col bg-frost text-obsidian pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-[420px] mx-auto flex-1 flex flex-col px-5 py-4">
        {/* Top Progress Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep(s => Math.max(0, s - 1))}
            className="w-9 h-9 rounded-full bg-white shadow-xs flex items-center justify-center text-obsidian disabled:opacity-30 active:scale-95 transition shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex-1 h-2 rounded-full bg-slate-200/80 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cobalt to-cobalt-ice transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <button
            type="button"
            onClick={() => finish(true)}
            className="text-xs font-bold text-slate-400 hover:text-obsidian px-1 shrink-0"
          >
            Skip
          </button>
        </div>

        {/* Slide Content */}
        <div key={step} className="page-transition flex-1 flex flex-col justify-center py-6">
          {step === 0 && (
            <div className="space-y-5">
              <div className="text-center space-y-1.5">
                <span className="text-xs font-bold text-cobalt">Step 1 of 6</span>
                <h1 className="text-2xl font-extrabold tracking-tight text-obsidian">
                  What’s your main goal?
                </h1>
                <p className="text-xs text-slate-500">
                  We’ll tailor your daily calories and macros around it.
                </p>
              </div>
              <div className="space-y-3">
                {GOAL_OPTIONS.map(opt => {
                  const selected = goal === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setGoal(opt.id)}
                      className={`w-full segment-card p-4 flex items-center justify-between gap-3 text-left transition active:scale-[0.98] ${
                        selected ? 'ring-2 ring-cobalt bg-cobalt-soft/40' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <div
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${opt.tone}`}
                        >
                          <i className={`ph-duotone ${opt.icon} text-2xl`} />
                        </div>
                        <div>
                          <div className="text-[15px] font-extrabold text-obsidian">
                            {opt.title}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
                        </div>
                      </div>
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                          selected ? 'bg-cobalt text-white' : 'bg-frost'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-6 text-center">
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-cobalt">Step 2 of 6</span>
                <h1 className="text-2xl font-extrabold tracking-tight text-obsidian">
                  When were you born?
                </h1>
                <p className="text-xs text-slate-500">
                  Used to calculate your resting energy burn accurately.
                </p>
              </div>

              <div className="segment-card p-6 space-y-5">
                <div>
                  <div className="text-[52px] font-extrabold text-cobalt tabular-nums leading-none">
                    {age}
                  </div>
                  <div className="text-xs font-semibold text-slate-400 mt-1">years old</div>
                </div>
                <input
                  type="date"
                  value={birthDate}
                  max={new Date().toISOString().slice(0, 10)}
                  min="1930-01-01"
                  onChange={e => setBirthDate(e.target.value)}
                  className="w-full px-4 py-3.5 rounded-2xl bg-frost text-center text-base font-bold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6 text-center">
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-cobalt">Step 3 of 6</span>
                <h1 className="text-2xl font-extrabold tracking-tight text-obsidian">
                  How tall are you?
                </h1>
              </div>

              <div className="inline-flex p-1 rounded-full bg-white shadow-xs">
                {(['Metric (kg / g)', 'Imperial (lb / oz)'] as const).map(u => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnits(u)}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold transition ${
                      units === u ? 'bg-cobalt text-white' : 'text-slate-500'
                    }`}
                  >
                    {u.includes('Metric') ? 'cm' : 'ft / in'}
                  </button>
                ))}
              </div>

              <div className="segment-card p-6 space-y-5">
                <div className="flex items-baseline justify-center gap-1.5">
                  <span className="text-[54px] font-extrabold text-obsidian tabular-nums leading-none">
                    {fmtHeight(heightCm)}
                  </span>
                  {!isImperial && (
                    <span className="text-lg font-bold text-slate-400">cm</span>
                  )}
                </div>

                <div className="space-y-1">
                  <input
                    type="range"
                    min={130}
                    max={220}
                    step={1}
                    value={heightCm}
                    onChange={e => setHeightCm(Number(e.target.value))}
                    className="w-full h-2 bg-slate-200 rounded-full appearance-none cursor-pointer accent-cobalt"
                  />
                  <RulerTicks />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5 text-center">
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-cobalt">Step 4 of 6</span>
                <h1 className="text-2xl font-extrabold tracking-tight text-obsidian">
                  Your weight &amp; goal
                </h1>
              </div>

              <div className="inline-flex p-1 rounded-full bg-white shadow-xs">
                {(['Metric (kg / g)', 'Imperial (lb / oz)'] as const).map(u => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnits(u)}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold transition ${
                      units === u ? 'bg-cobalt text-white' : 'text-slate-500'
                    }`}
                  >
                    {u.includes('Metric') ? 'kg' : 'lb'}
                  </button>
                ))}
              </div>

              <div className="segment-card p-5 space-y-3">
                <div className="text-xs font-bold text-slate-400">Current Weight</div>
                <div className="flex items-baseline justify-center gap-1.5">
                  <span className="text-4xl font-extrabold text-obsidian tabular-nums">
                    {fmtWeight(weightKg)}
                  </span>
                  <span className="text-sm font-bold text-slate-400">
                    {isImperial ? 'lb' : 'kg'}
                  </span>
                </div>
                <div>
                  <input
                    type="range"
                    min={35}
                    max={180}
                    step={0.5}
                    value={weightKg}
                    onChange={e => setWeightKg(Number(e.target.value))}
                    className="w-full h-2 bg-slate-200 rounded-full appearance-none cursor-pointer accent-cobalt"
                  />
                  <RulerTicks />
                </div>
              </div>

              <div className="segment-card p-5 space-y-3">
                <div className="text-xs font-bold text-slate-400">Target Weight</div>
                <div className="flex items-baseline justify-center gap-1.5">
                  <span className="text-4xl font-extrabold text-cobalt tabular-nums">
                    {fmtWeight(targetWeightKg)}
                  </span>
                  <span className="text-sm font-bold text-slate-400">
                    {isImperial ? 'lb' : 'kg'}
                  </span>
                </div>
                <div>
                  <input
                    type="range"
                    min={35}
                    max={180}
                    step={0.5}
                    value={targetWeightKg}
                    onChange={e => setTargetWeightKg(Number(e.target.value))}
                    className="w-full h-2 bg-slate-200 rounded-full appearance-none cursor-pointer accent-cobalt"
                  />
                  <RulerTicks />
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div className="text-center space-y-1.5">
                <span className="text-xs font-bold text-cobalt">Step 5 of 6</span>
                <h1 className="text-2xl font-extrabold tracking-tight text-obsidian">
                  How active are you?
                </h1>
              </div>

              <div className="space-y-2.5">
                {ACTIVITY_OPTIONS.map(opt => {
                  const selected = activityLevel === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setActivityLevel(opt.id)}
                      className={`w-full segment-card p-4 flex items-center justify-between text-left transition active:scale-[0.98] ${
                        selected ? 'ring-2 ring-cobalt bg-cobalt-soft/40' : ''
                      }`}
                    >
                      <div>
                        <div className="text-sm font-extrabold text-obsidian">{opt.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
                      </div>
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                          selected ? 'bg-cobalt text-white' : 'bg-frost'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-5 text-center">
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-emerald-600">All Set</span>
                <h1 className="text-2xl font-extrabold tracking-tight text-obsidian">
                  Your daily plan is ready
                </h1>
                <p className="text-xs text-slate-500">
                  You can adjust these anytime inside Profile.
                </p>
              </div>

              <div className="hero-obsidian-card p-6 space-y-2">
                <div className="text-xs font-semibold text-white/80">Daily Calories</div>
                <div className="text-5xl font-extrabold text-white tabular-nums leading-none">
                  {targetKcal.toLocaleString()}
                </div>
                <div className="text-xs text-white/75 tabular-nums pt-1">
                  Estimated TDEE: {tdeeKcal.toLocaleString()} kcal
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 tabular-nums">
                <div className="segment-card p-3.5 bg-emerald-50 space-y-1">
                  <i className="ph-duotone ph-barbell text-xl text-emerald-600" />
                  <div className="text-xs font-semibold text-emerald-600">Protein</div>
                  <div className="text-base font-extrabold text-emerald-700">{targetProtein}g</div>
                </div>
                <div className="segment-card p-3.5 bg-yellow-50 space-y-1">
                  <i className="ph-duotone ph-grains text-xl text-yellow-600" />
                  <div className="text-xs font-semibold text-yellow-600">Carbs</div>
                  <div className="text-base font-extrabold text-yellow-700">{targetCarbs}g</div>
                </div>
                <div className="segment-card p-3.5 bg-orange-50 space-y-1">
                  <i className="ph-duotone ph-avocado text-xl text-orange-500" />
                  <div className="text-xs font-semibold text-orange-600">Fat</div>
                  <div className="text-base font-extrabold text-orange-700">{targetFat}g</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Primary CTA */}
        <button
          type="button"
          disabled={saving}
          onClick={() => (step < totalSteps - 1 ? setStep(s => s + 1) : finish(false))}
          className="w-full py-3.5 rounded-full bg-gradient-to-r from-cobalt to-cobalt-ice text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 active:scale-95 transition disabled:opacity-60"
        >
          <span>
            {saving
              ? 'Saving Plan...'
              : step < totalSteps - 1
                ? 'Continue'
                : 'Start My Plan'}
          </span>
          {step < totalSteps - 1 && <ArrowRight className="w-4 h-4 stroke-[2.4]" />}
        </button>
      </div>
    </div>
  );
}
