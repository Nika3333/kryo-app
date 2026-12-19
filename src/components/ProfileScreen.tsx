import { Lock, LogOut, ShieldCheck, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { kryoApi } from '../api/client';
import type { UserProfile } from '../types';
import { APP_VERSION } from '../version';
import { FoodBadge } from './FoodBadge';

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

export function ProfileScreen({
  profile,
  linkedProviders,
  hasPassword,
  onProfileUpdated,
  onPasswordSet,
  onOpenOnboarding,
  onLogout,
  onDeleteAccount,
  onToast
}: ProfileScreenProps) {
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [editing, setEditing] = useState(false);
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
      setEditing(false);
      onToast('Profile saved');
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

  async function toggleUnits() {
    const nextUnits =
      draft.units === 'Metric (kg / g)' ? 'Imperial (lb / oz)' : 'Metric (kg / g)';
    const next = { ...draft, units: nextUnits };
    setDraft(next);
    const updated = await kryoApi.updateUserProfile({ units: nextUnits });
    onProfileUpdated(updated);
    onToast(`Switched to ${nextUnits}`);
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

  return (
    <div className="p-4 pb-6 space-y-4 bg-frost min-h-full relative">
      <div className="flex items-center justify-between pt-0.5">
        <h2 className="text-[24px] font-extrabold tracking-tight text-obsidian leading-none">
          Profile
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setEditing(v => !v)}
            className="px-3.5 py-1.5 rounded-full bg-white shadow-xs text-xs font-bold text-obsidian active:scale-95 transition"
          >
            {editing ? 'Cancel' : 'Edit'}
          </button>
          {editing && (
            <button
              disabled={saving}
              onClick={() => saveProfile()}
              className="px-3.5 py-1.5 rounded-full bg-cobalt text-white text-xs font-bold active:scale-95 transition shadow-xs"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          )}
        </div>
      </div>

      {/* Vibrant User Hero Card */}
      <div className="ios-fade-up hero-obsidian-card p-5 space-y-4">
        <div className="flex items-center gap-3.5">
          <div className="w-14 h-14 rounded-2xl bg-white/20 text-white flex items-center justify-center font-extrabold text-lg shrink-0 backdrop-blur-sm">
            {initials || 'AM'}
          </div>
          <div className="min-w-0 flex-1">
            {editing ? (
              <div className="space-y-1.5">
                <input
                  type="text"
                  value={draft.name}
                  onChange={e => setDraft({ ...draft, name: e.target.value })}
                  className="w-full px-3 py-1 rounded-xl bg-white/20 text-sm font-bold text-white focus:outline-none"
                />
                <input
                  type="date"
                  value={draft.birthDate || '1998-06-15'}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={e => setDraft({ ...draft, birthDate: e.target.value })}
                  className="w-full px-3 py-1 rounded-xl bg-white/15 text-xs text-white/95 focus:outline-none"
                />
                <select
                  value={draft.activityLevel}
                  onChange={e => setDraft({ ...draft, activityLevel: e.target.value })}
                  className="w-full px-3 py-1 rounded-xl bg-white/20 text-xs text-white focus:outline-none"
                >
                  <option className="text-obsidian">Sedentary (desk job)</option>
                  <option className="text-obsidian">Lightly Active (1-3x/wk)</option>
                  <option className="text-obsidian">Moderately Active (4-5x/wk)</option>
                  <option className="text-obsidian">Very Active (6-7x/wk)</option>
                </select>
              </div>
            ) : (
              <>
                <h3 className="text-lg font-extrabold text-white leading-tight">{draft.name}</h3>
                <p className="text-xs text-white/80 font-medium">{draft.handle}</p>
                <p className="text-[11px] text-white/70 mt-0.5">{draft.activityLevel}</p>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 pt-3 border-t border-white/15 text-center tabular-nums">
          <div className="p-2 rounded-2xl bg-white/15">
            <div className="text-[10px] text-white/70">Age</div>
            <div className="text-xs font-extrabold text-white mt-0.5">{draft.age}</div>
          </div>
          <div className="p-2 rounded-2xl bg-white/15">
            <div className="text-[10px] text-white/70">Height</div>
            {editing ? (
              <input
                type="number"
                value={draft.heightCm}
                onChange={e => setDraft({ ...draft, heightCm: Number(e.target.value) })}
                className="w-full mt-0.5 bg-white/20 rounded text-center text-xs font-bold text-white"
              />
            ) : (
              <div className="text-xs font-extrabold text-white mt-0.5">
                {displayHeight(draft.heightCm)}
              </div>
            )}
          </div>
          <div className="p-2 rounded-2xl bg-white/15">
            <div className="text-[10px] text-white/70">Weight</div>
            {editing ? (
              <input
                type="number"
                step="0.1"
                value={draft.weightKg}
                onChange={e => setDraft({ ...draft, weightKg: Number(e.target.value) })}
                className="w-full mt-0.5 bg-white/20 rounded text-center text-xs font-bold text-white"
              />
            ) : (
              <div className="text-xs font-extrabold text-white mt-0.5">
                {displayWeight(draft.weightKg)}
              </div>
            )}
          </div>
          <div className="p-2 rounded-2xl bg-white/15">
            <div className="text-[10px] text-white/70">Goal</div>
            {editing ? (
              <input
                type="number"
                step="0.1"
                value={draft.targetWeightKg}
                onChange={e => setDraft({ ...draft, targetWeightKg: Number(e.target.value) })}
                className="w-full mt-0.5 bg-white/20 rounded text-center text-xs font-bold text-white"
              />
            ) : (
              <div className="text-xs font-extrabold text-white mt-0.5">
                {displayWeight(draft.targetWeightKg)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Daily Targets */}
      <div className="ios-fade-up segment-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-extrabold text-obsidian">Daily Targets</span>
          <button
            onClick={onOpenOnboarding}
            className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-cobalt-soft text-cobalt active:scale-95 transition"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Goal Wizard</span>
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
          <div className="p-3 rounded-2xl bg-orange-50 flex justify-between items-center gap-2">
            <span className="text-orange-600 font-medium flex items-center gap-1">
              <i className="ph-duotone ph-fire text-sm" />
              <span>Calories</span>
            </span>
            {editing ? (
              <input
                type="number"
                value={draft.targetKcal}
                onChange={e => setDraft({ ...draft, targetKcal: Number(e.target.value) })}
                className="w-16 text-right px-2 py-0.5 rounded-lg bg-white font-bold text-orange-700"
              />
            ) : (
              <strong className="text-orange-700">{draft.targetKcal.toLocaleString()}</strong>
            )}
          </div>
          <div className="p-3 rounded-2xl bg-emerald-50 flex justify-between items-center gap-2">
            <span className="text-emerald-600 font-medium">Protein</span>
            {editing ? (
              <input
                type="number"
                value={draft.targetProtein}
                onChange={e => setDraft({ ...draft, targetProtein: Number(e.target.value) })}
                className="w-14 text-right px-2 py-0.5 rounded-lg bg-white font-bold text-emerald-700"
              />
            ) : (
              <strong className="text-emerald-700">
                {draft.targetProtein}g · {pPct}%
              </strong>
            )}
          </div>
          <div className="p-3 rounded-2xl bg-yellow-50 flex justify-between items-center gap-2">
            <span className="text-yellow-600 font-medium">Carbs</span>
            {editing ? (
              <input
                type="number"
                value={draft.targetCarbs}
                onChange={e => setDraft({ ...draft, targetCarbs: Number(e.target.value) })}
                className="w-14 text-right px-2 py-0.5 rounded-lg bg-white font-bold text-yellow-700"
              />
            ) : (
              <strong className="text-yellow-700">
                {draft.targetCarbs}g · {cPct}%
              </strong>
            )}
          </div>
          <div className="p-3 rounded-2xl bg-orange-50 flex justify-between items-center gap-2">
            <span className="text-orange-600 font-medium">Fat</span>
            {editing ? (
              <input
                type="number"
                value={draft.targetFat}
                onChange={e => setDraft({ ...draft, targetFat: Number(e.target.value) })}
                className="w-14 text-right px-2 py-0.5 rounded-lg bg-white font-bold text-orange-700"
              />
            ) : (
              <strong className="text-orange-700">
                {draft.targetFat}g · {fPct}%
              </strong>
            )}
          </div>
        </div>
      </div>

      {/* Connected Services & Preferences */}
      <div className="ios-fade-up segment-card p-5 space-y-3">
        <span className="text-sm font-extrabold text-obsidian block">Preferences</span>
        <div className="flex items-center justify-between py-1 text-xs">
          <div className="flex items-center gap-2.5">
            <FoodBadge art="ph-heartbeat" sizeClass="w-9 h-9" iconSize="text-lg" />
            <span className="font-semibold text-obsidian">Health Connect</span>
          </div>
          <button
            onClick={toggleHealthSync}
            className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
              draft.appleHealthSync ? 'bg-emerald-50 text-emerald-600' : 'bg-frost text-slate-500'
            }`}
          >
            {draft.appleHealthSync ? 'Connected' : 'Off'}
          </button>
        </div>
        <div className="flex items-center justify-between py-2 border-t border-slate-100 text-xs">
          <span className="font-semibold text-obsidian">Units</span>
          <button
            onClick={toggleUnits}
            className="text-xs text-cobalt font-bold hover:underline"
          >
            {draft.units}
          </button>
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
          <span className="font-semibold text-obsidian">App Version</span>
          <span className="text-xs font-bold text-slate-400 tabular-nums">v{APP_VERSION}</span>
        </div>
      </div>

      {/* Security & Account */}
      <div className="ios-fade-up segment-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span className="text-sm font-extrabold text-obsidian">Security</span>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-600">
            Protected
          </span>
        </div>

        {draft.email && (
          <div className="flex items-center justify-between py-1 text-xs">
            <span className="font-semibold text-obsidian">Account</span>
            <span className="text-xs text-slate-500 truncate max-w-[190px]">{draft.email}</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs flex-wrap">
          <span className="font-semibold text-obsidian">Sign-in methods</span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {hasPassword && (
              <span className="px-2 py-0.5 rounded-full bg-frost text-slate-600 text-[10px] font-bold">
                Email
              </span>
            )}
            {linkedProviders.map(p => (
              <span
                key={p}
                className="px-2 py-0.5 rounded-full bg-cobalt-soft text-cobalt text-[10px] font-bold capitalize"
              >
                {p}
              </span>
            ))}
          </div>
        </div>

        <button
          onClick={() => {
            setShowPwForm(v => !v);
            setPwError(null);
          }}
          className="w-full py-2.5 rounded-full bg-frost text-obsidian text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>
            {showPwForm
              ? 'Cancel Password Change'
              : hasPassword
                ? 'Change Password'
                : 'Set Password'}
          </span>
        </button>

        {showPwForm && (
          <form onSubmit={handleChangePassword} className="space-y-2.5 pt-1">
            {hasPassword && (
              <input
                type="password"
                required
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-frost text-xs font-medium text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              />
            )}
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              placeholder="New password (8+ chars, letter & number)"
              className="w-full px-3.5 py-2.5 rounded-2xl bg-frost text-xs font-medium text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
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

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            onClick={() => setConfirmModal('logout')}
            className="py-2.5 rounded-full bg-slate-100 text-obsidian text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
          <button
            onClick={() => setConfirmModal('delete')}
            className="py-2.5 rounded-full bg-rose-50 text-rose-600 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Account</span>
          </button>
        </div>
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
