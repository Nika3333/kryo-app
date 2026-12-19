import { ChevronLeft, ChevronRight, Lock, LogOut, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { kryoApi } from '../api/client';
import type { UserProfile } from '../types';
import { APP_VERSION } from '../version';

interface ProfileScreenProps {
  profile: UserProfile;
  linkedProviders: string[];
  hasPassword: boolean;
  onProfileUpdated: (updated: UserProfile) => void;
  onPasswordSet: () => void;
  onOpenOnboarding: () => void;
  onLogout: () => void;
  onDeleteAccount: () => Promise<void>;
  onToast: (msg: string) => void;
}

const ACTIVITY_OPTIONS = [
  'Sedentary (desk job)',
  'Lightly Active (1-3x/wk)',
  'Moderately Active (4-5x/wk)',
  'Very Active (6-7x/wk)'
] as const;

function calcAgeFromBirthDate(birthDate?: string | null, fallback = 26): number {
  if (!birthDate) return fallback;
  const dob = new Date(birthDate);
  if (Number.isNaN(dob.getTime())) return fallback;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
  return Math.max(13, Math.min(100, age));
}

function getActivityMultiplier(level: string): number {
  if (level.startsWith('Sedentary')) return 1.2;
  if (level.startsWith('Lightly')) return 1.375;
  if (level.startsWith('Very')) return 1.725;
  return 1.55;
}

export function ProfileScreen({
  profile,
  linkedProviders,
  hasPassword,
  onProfileUpdated,
  onPasswordSet,
  onLogout,
  onDeleteAccount,
  onToast
}: ProfileScreenProps) {
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showPwForm, setShowPwForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<'logout' | 'delete' | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  async function saveProfile(nextDraft: UserProfile = draft) {
    setSaving(true);
    try {
      const updated = await kryoApi.updateUserProfile(nextDraft);
      onProfileUpdated(updated);
      setEditOpen(false);
      onToast('Profile saved');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save profile');
    } finally {
      setSaving(false);
    }
  }

  async function toggleHealthSync() {
    const next = { ...draft, appleHealthSync: !draft.appleHealthSync };
    setDraft(next);
    const updated = await kryoApi.updateUserProfile({ appleHealthSync: next.appleHealthSync });
    onProfileUpdated(updated);
    onToast(updated.appleHealthSync ? 'Health Connect synced' : 'Health Connect paused');
  }

  async function setUnitsMode(mode: 'metric' | 'imperial') {
    const nextUnits = mode === 'imperial' ? 'Imperial (lb / oz)' : 'Metric (kg / g)';
    if (draft.units === nextUnits) return;
    const next = { ...draft, units: nextUnits };
    setDraft(next);
    const updated = await kryoApi.updateUserProfile({ units: nextUnits });
    onProfileUpdated(updated);
    onToast(`Switched to ${mode === 'imperial' ? 'Imperial (lb)' : 'Metric (kg)'}`);
  }

  function autoCalculateTargets() {
    const age = calcAgeFromBirthDate(draft.birthDate, draft.age || 26);
    const weight = Math.max(30, draft.weightKg || 70);
    const height = Math.max(120, draft.heightCm || 175);
    const bmr = 10 * weight + 6.25 * height - 5 * age + 5;
    const tdee = Math.round(bmr * getActivityMultiplier(draft.activityLevel));
    const goalWeight = draft.targetWeightKg || weight;
    const delta = goalWeight < weight - 0.5 ? -400 : goalWeight > weight + 0.5 ? 250 : 0;
    const targetKcal = Math.max(1200, Math.round((tdee + delta) / 10) * 10);
    const targetProtein = Math.round(weight * 2.0);
    const targetFat = Math.round((targetKcal * 0.25) / 9);
    const targetCarbs = Math.max(
      50,
      Math.round((targetKcal - targetProtein * 4 - targetFat * 9) / 4)
    );
    setDraft({
      ...draft,
      age,
      tdeeKcal: tdee,
      targetKcal,
      targetProtein,
      targetCarbs,
      targetFat
    });
    onToast(`Calculated ${targetKcal.toLocaleString()} kcal target`);
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwSaving(true);
    try {
      await kryoApi.changePassword({
        currentPassword: hasPassword ? currentPassword : undefined,
        newPassword
      });
      setCurrentPassword('');
      setNewPassword('');
      setShowPwForm(false);
      onPasswordSet();
      onToast('Password updated');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Could not update password');
    } finally {
      setPwSaving(false);
    }
  }

  async function handleConfirmDelete() {
    setDeleting(true);
    try {
      await onDeleteAccount();
    } catch (err) {
      setDeleting(false);
      setConfirmModal(null);
      onToast(err instanceof Error ? err.message : 'Could not delete account');
    }
  }

  const isImperial = draft.units.includes('Imperial');
  const displayWeight = (kg: number) =>
    isImperial ? `${(kg * 2.20462).toFixed(1)} lb` : `${kg} kg`;
  const displayHeight = (cm: number) => {
    if (!isImperial) return `${cm} cm`;
    const totalIn = Math.round(cm / 2.54);
    return `${Math.floor(totalIn / 12)}'${totalIn % 12}"`;
  };

  const initials = draft.name
    .split(' ')
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const totalMacroCals = Math.max(
    1,
    draft.targetProtein * 4 + draft.targetCarbs * 4 + draft.targetFat * 9
  );
  const pPct = Math.round(((draft.targetProtein * 4) / totalMacroCals) * 100);
  const cPct = Math.round(((draft.targetCarbs * 4) / totalMacroCals) * 100);
  const fPct = Math.max(0, 100 - pPct - cPct);

  const shortActivity = draft.activityLevel.split(' (')[0];
  const authMethodLabel = [
    hasPassword ? 'Email' : null,
    ...linkedProviders.map(p => p.charAt(0).toUpperCase() + p.slice(1))
  ]
    .filter(Boolean)
    .join(' · ');

  // Full-screen Edit Profile view (zero modal centering/scroll issues)
  if (editOpen) {
    return (
      <div className="edit-page-enter p-4 pb-6 space-y-4 bg-frost min-h-full">
        <div className="flex items-center justify-between pt-0.5">
          <button
            onClick={() => {
              setDraft(profile);
              setEditOpen(false);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white shadow-xs text-xs font-bold text-obsidian active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <h2 className="text-[17px] font-extrabold text-obsidian">Edit Profile</h2>
          <button
            disabled={saving}
            onClick={() => saveProfile()}
            className="px-4 py-1.5 rounded-full bg-cobalt text-white shadow-xs text-xs font-bold active:scale-95 transition disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>

        {/* Basic Info */}
        <div className="space-y-1.5">
          <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Personal Info
          </div>
          <div className="segment-card p-4 space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-400 px-1">Name</span>
              <input
                type="text"
                value={draft.name}
                onChange={e => setDraft({ ...draft, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-frost font-semibold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-400 px-1">Birth Date</span>
                <input
                  type="date"
                  value={draft.birthDate || '1998-06-15'}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={e => setDraft({ ...draft, birthDate: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-2xl bg-frost font-semibold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-400 px-1">Activity</span>
                <select
                  value={draft.activityLevel}
                  onChange={e => setDraft({ ...draft, activityLevel: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-2xl bg-frost font-semibold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                >
                  {ACTIVITY_OPTIONS.map(opt => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </div>

        {/* Body Metrics */}
        <div className="space-y-1.5">
          <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Body Metrics
          </div>
          <div className="segment-card p-4 grid grid-cols-3 gap-2.5 text-xs tabular-nums">
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-400 px-1">Height (cm)</span>
              <input
                type="number"
                value={draft.heightCm}
                onChange={e => setDraft({ ...draft, heightCm: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-2xl bg-frost font-extrabold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-400 px-1">Weight (kg)</span>
              <input
                type="number"
                step="0.1"
                value={draft.weightKg}
                onChange={e => setDraft({ ...draft, weightKg: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-2xl bg-frost font-extrabold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-cobalt/80 px-1">Goal (kg)</span>
              <input
                type="number"
                step="0.1"
                value={draft.targetWeightKg}
                onChange={e => setDraft({ ...draft, targetWeightKg: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-2xl bg-cobalt-soft font-extrabold text-cobalt focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              />
            </label>
          </div>
        </div>

        {/* Daily Targets */}
        <div className="space-y-1.5">
          <div className="px-2 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Daily Targets
            </span>
            <button
              type="button"
              onClick={autoCalculateTargets}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-cobalt active:opacity-70"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto-calculate</span>
            </button>
          </div>
          <div className="segment-card p-4 grid grid-cols-2 gap-2.5 text-xs tabular-nums">
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-orange-600 px-1">Calories (kcal)</span>
              <input
                type="number"
                value={draft.targetKcal}
                onChange={e => setDraft({ ...draft, targetKcal: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-2xl bg-orange-50 font-extrabold text-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-300"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-emerald-600 px-1">Protein (g)</span>
              <input
                type="number"
                value={draft.targetProtein}
                onChange={e => setDraft({ ...draft, targetProtein: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-2xl bg-emerald-50 font-extrabold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-300"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-yellow-600 px-1">Carbs (g)</span>
              <input
                type="number"
                value={draft.targetCarbs}
                onChange={e => setDraft({ ...draft, targetCarbs: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-2xl bg-yellow-50 font-extrabold text-yellow-700 focus:outline-none focus:ring-2 focus:ring-yellow-300"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-orange-600 px-1">Fat (g)</span>
              <input
                type="number"
                value={draft.targetFat}
                onChange={e => setDraft({ ...draft, targetFat: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-2xl bg-orange-50 font-extrabold text-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-300"
              />
            </label>
          </div>
        </div>

        <button
          disabled={saving}
          onClick={() => saveProfile()}
          className="w-full py-3.5 rounded-full bg-cobalt text-white text-sm font-bold active:scale-95 transition disabled:opacity-60 shadow-sm"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 pb-6 space-y-4 bg-frost min-h-full relative">
      {/* Top Header */}
      <div className="flex items-center justify-between pt-0.5">
        <h2 className="text-[24px] font-extrabold tracking-tight text-obsidian leading-none">
          Profile
        </h2>
        <button
          onClick={() => setEditOpen(true)}
          className="px-3.5 py-1.5 rounded-full bg-cobalt/10 border border-cobalt/25 text-cobalt backdrop-blur-md text-xs font-bold active:scale-95 transition"
        >
          Edit
        </button>
      </div>

      {/* Kalorio-style Light Profile Summary Card */}
      <div className="ios-fade-up segment-card p-5 space-y-4">
        <div className="flex items-center gap-3.5">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-cobalt to-cyan-400 text-white flex items-center justify-center font-extrabold text-xl shrink-0 shadow-sm">
            {initials || 'KR'}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-[19px] font-extrabold text-obsidian leading-tight truncate">
              {draft.name}
            </h3>
            <p className="text-xs text-slate-400 font-medium truncate mt-0.5">
              {draft.email || draft.handle}
            </p>
            <div className="inline-flex items-center gap-1.5 mt-1.5 px-2.5 py-0.5 rounded-full bg-cobalt-soft text-cobalt text-[11px] font-bold">
              <i className="ph-duotone ph-lightning text-xs" />
              <span>{shortActivity}</span>
            </div>
          </div>
        </div>

        {/* Compact Body Stats Strip */}
        <button
          onClick={() => setEditOpen(true)}
          className="w-full grid grid-cols-4 gap-2 pt-3 border-t border-slate-100 text-center tabular-nums active:opacity-80 transition"
        >
          <div className="py-2 px-1 rounded-2xl bg-frost">
            <div className="text-[10px] font-semibold text-slate-400">Age</div>
            <div className="text-[13px] font-extrabold text-obsidian mt-0.5">{draft.age}</div>
          </div>
          <div className="py-2 px-1 rounded-2xl bg-frost">
            <div className="text-[10px] font-semibold text-slate-400">Height</div>
            <div className="text-[13px] font-extrabold text-obsidian mt-0.5">
              {displayHeight(draft.heightCm)}
            </div>
          </div>
          <div className="py-2 px-1 rounded-2xl bg-frost">
            <div className="text-[10px] font-semibold text-slate-400">Weight</div>
            <div className="text-[13px] font-extrabold text-obsidian mt-0.5">
              {displayWeight(draft.weightKg)}
            </div>
          </div>
          <div className="py-2 px-1 rounded-2xl bg-cobalt-soft/70">
            <div className="text-[10px] font-semibold text-cobalt/80">Goal</div>
            <div className="text-[13px] font-extrabold text-cobalt mt-0.5">
              {displayWeight(draft.targetWeightKg)}
            </div>
          </div>
        </button>
      </div>

      {/* Daily Goals Card */}
      <div className="ios-fade-up segment-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-extrabold text-obsidian">Daily Goals</span>
          <button
            onClick={() => setEditOpen(true)}
            className="text-[11px] font-bold px-3 py-1 rounded-full bg-cobalt/10 border border-cobalt/25 text-cobalt backdrop-blur-md active:scale-95 transition"
          >
            Edit
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
          <div className="p-3 rounded-2xl bg-orange-50/90 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/80 text-orange-500 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-fire text-lg" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-orange-600/80">Calories</div>
              <div className="text-sm font-extrabold text-orange-700 leading-tight">
                {draft.targetKcal.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-emerald-50/90 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/80 text-emerald-500 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-barbell text-lg" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-emerald-600/80">Protein · {pPct}%</div>
              <div className="text-sm font-extrabold text-emerald-700 leading-tight">
                {draft.targetProtein}g
              </div>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-yellow-50/90 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/80 text-yellow-500 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-grains text-lg" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-yellow-600/80">Carbs · {cPct}%</div>
              <div className="text-sm font-extrabold text-yellow-700 leading-tight">
                {draft.targetCarbs}g
              </div>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-orange-50/70 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/80 text-orange-500 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-avocado text-lg" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-orange-600/80">Fat · {fPct}%</div>
              <div className="text-sm font-extrabold text-orange-700 leading-tight">
                {draft.targetFat}g
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Grouped Settings — Kalorio / iOS style */}
      <div className="space-y-1.5">
        <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Settings
        </div>
        <div className="ios-fade-up segment-card overflow-hidden divide-y divide-slate-100">
          <button
            onClick={() => setEditOpen(true)}
            className="w-full px-4 py-3.5 flex items-center gap-3 active:bg-frost transition text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-cobalt-soft text-cobalt flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-user-circle text-xl" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-bold text-obsidian leading-tight">
                Personal Details
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                Age, height, weight & goals
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
          </button>

          <div className="px-4 py-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-heartbeat text-xl" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-bold text-obsidian leading-tight">
                Health Connect
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                {draft.appleHealthSync ? 'Syncing activity & weight' : 'Sync paused'}
              </div>
            </div>
            <button
              role="switch"
              aria-checked={draft.appleHealthSync}
              onClick={toggleHealthSync}
              className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors shrink-0 ${
                draft.appleHealthSync ? 'bg-emerald-500' : 'bg-slate-200'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                  draft.appleHealthSync ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="px-4 py-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-yellow-50 text-yellow-600 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-ruler text-xl" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-bold text-obsidian leading-tight">Units</div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                {isImperial ? 'Imperial (lb / ft)' : 'Metric (kg / cm)'}
              </div>
            </div>
            <div className="inline-flex p-0.5 rounded-full bg-frost shrink-0">
              <button
                type="button"
                onClick={() => setUnitsMode('metric')}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                  !isImperial ? 'bg-white text-cobalt shadow-xs' : 'text-slate-400'
                }`}
              >
                kg
              </button>
              <button
                type="button"
                onClick={() => setUnitsMode('imperial')}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                  isImperial ? 'bg-white text-cobalt shadow-xs' : 'text-slate-400'
                }`}
              >
                lb
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Account & Security Group */}
      <div className="space-y-1.5">
        <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Account & Security
        </div>
        <div className="ios-fade-up segment-card overflow-hidden divide-y divide-slate-100">
          <div className="px-4 py-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-bold text-obsidian leading-tight">
                Sign-in Protection
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                {authMethodLabel || 'Protected'}
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[10px] font-bold">
              Active
            </span>
          </div>

          <button
            onClick={() => {
              setShowPwForm(v => !v);
              setPwError(null);
            }}
            className="w-full px-4 py-3.5 flex items-center gap-3 active:bg-frost transition text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-bold text-obsidian leading-tight">
                {hasPassword ? 'Change Password' : 'Set Password'}
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                {showPwForm ? 'Close password form' : 'Keep your account secure'}
              </div>
            </div>
            <ChevronRight
              className={`w-4 h-4 text-slate-300 shrink-0 transition-transform ${
                showPwForm ? 'rotate-90' : ''
              }`}
            />
          </button>

          {showPwForm && (
            <form onSubmit={handleChangePassword} className="px-4 py-3.5 space-y-2.5 bg-frost/50">
              {hasPassword && (
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white text-xs font-medium text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                />
              )}
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="New password (8+ chars, letter & number)"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white text-xs font-medium text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              />
              {pwError && (
                <div className="px-3 py-2 rounded-xl bg-rose-50 text-rose-600 text-[11px] font-semibold">
                  {pwError}
                </div>
              )}
              <button
                type="submit"
                disabled={pwSaving}
                className="w-full py-2.5 rounded-full bg-cobalt text-white text-xs font-bold active:scale-95 transition disabled:opacity-60"
              >
                {pwSaving ? 'Updating...' : 'Save Password'}
              </button>
            </form>
          )}

          <div className="px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-frost text-slate-400 flex items-center justify-center shrink-0">
                <i className="ph-duotone ph-info text-xl" />
              </div>
              <span className="text-[14px] font-bold text-obsidian">App Version</span>
            </div>
            <span className="text-xs font-bold text-slate-400 tabular-nums">v{APP_VERSION}</span>
          </div>
        </div>
      </div>

      {/* Sign Out & Delete Group */}
      <div className="ios-fade-up segment-card overflow-hidden divide-y divide-slate-100">
        <button
          onClick={() => setConfirmModal('logout')}
          className="w-full px-4 py-3.5 flex items-center gap-3 active:bg-frost transition text-left"
        >
          <div className="w-9 h-9 rounded-xl bg-slate-100 text-obsidian flex items-center justify-center shrink-0">
            <LogOut className="w-4 h-4" />
          </div>
          <span className="flex-1 text-[14px] font-bold text-obsidian">Sign Out</span>
          <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
        </button>

        <button
          onClick={() => setConfirmModal('delete')}
          className="w-full px-4 py-3.5 flex items-center gap-3 active:bg-rose-50/60 transition text-left"
        >
          <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <Trash2 className="w-4 h-4" />
          </div>
          <span className="flex-1 text-[14px] font-bold text-rose-600">Delete Account</span>
          <ChevronRight className="w-4 h-4 text-rose-200 shrink-0" />
        </button>
      </div>

      {/* Confirmation Modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-obsidian/45 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="ios-fade-up w-full max-w-[330px] bg-white rounded-[28px] p-5 space-y-4 shadow-2xl text-center">
            <div
              className={`w-12 h-12 mx-auto rounded-2xl flex items-center justify-center ${
                confirmModal === 'delete'
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-slate-100 text-obsidian'
              }`}
            >
              {confirmModal === 'delete' ? (
                <Trash2 className="w-5 h-5" />
              ) : (
                <LogOut className="w-5 h-5" />
              )}
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-obsidian">
                {confirmModal === 'delete' ? 'Delete Account?' : 'Sign Out?'}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {confirmModal === 'delete'
                  ? 'Are you sure? This will permanently delete your account, meals, custom foods, and chat history.'
                  : 'Are you sure you want to sign out of KRYO on this device?'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                disabled={deleting}
                onClick={() => setConfirmModal(null)}
                className="py-2.5 rounded-full bg-frost text-obsidian text-xs font-bold active:scale-95 transition"
              >
                Cancel
              </button>
              <button
                disabled={deleting}
                onClick={() => {
                  if (confirmModal === 'delete') {
                    handleConfirmDelete();
                  } else {
                    setConfirmModal(null);
                    onLogout();
                  }
                }}
                className={`py-2.5 rounded-full text-white text-xs font-bold active:scale-95 transition disabled:opacity-60 ${
                  confirmModal === 'delete' ? 'bg-rose-600' : 'bg-cobalt'
                }`}
              >
                {deleting
                  ? 'Deleting...'
                  : confirmModal === 'delete'
                    ? 'Yes, Delete'
                    : 'Yes, Sign Out'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
