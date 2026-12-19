import { useEffect, useState } from 'react';
import { kryoApi } from '../api/client';
import type { UserProfile } from '../types';
import { APP_VERSION } from '../version';

interface ProfileScreenProps {
  profile: UserProfile;
  onProfileUpdated: (updated: UserProfile) => void;
  onToast: (msg: string) => void;
}

export function ProfileScreen({ profile, onProfileUpdated, onToast }: ProfileScreenProps) {
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  async function saveProfile(nextDraft: UserProfile = draft) {
    setSaving(true);
    try {
      const updated = await kryoApi.updateUserProfile(nextDraft);
      onProfileUpdated(updated);
      setEditing(false);
      onToast('Profile settings saved');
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

  const isImperial = draft.units.includes('Imperial');
  const displayWeight = (kg: number) =>
    isImperial ? `${(kg * 2.20462).toFixed(1)}lb` : `${kg}kg`;
  const displayHeight = (cm: number) => {
    if (!isImperial) return `${cm}cm`;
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
    <div className="p-4 pb-8 space-y-4 bg-frost min-h-full">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-cobalt">
            Account &amp; Targets
          </span>
          <h2 className="text-xl font-extrabold tracking-tight text-obsidian">Profile</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setEditing(v => !v)}
            className="px-3 py-1.5 rounded-full bg-white border border-slate-200 text-xs font-bold text-obsidian"
          >
            {editing ? 'Cancel' : 'Edit'}
          </button>
          <button
            disabled={saving}
            onClick={() => saveProfile()}
            className="px-3 py-1.5 rounded-full bg-obsidian text-white text-xs font-bold"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      {/* ZONE A: DARK OBSIDIAN USER IDENTITY & BIOMETRICS HERO CARD */}
      <div className="hero-obsidian-card p-4 space-y-4">
        <div className="flex items-center gap-3.5">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cobalt to-cobalt-ice text-white flex items-center justify-center font-extrabold text-lg shrink-0">
            {initials || 'AM'}
          </div>
          <div className="min-w-0 flex-1">
            {editing ? (
              <div className="space-y-1.5">
                <input
                  type="text"
                  value={draft.name}
                  onChange={e => setDraft({ ...draft, name: e.target.value })}
                  className="w-full px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 text-sm font-bold text-white"
                />
                <input
                  type="text"
                  value={draft.handle}
                  onChange={e => setDraft({ ...draft, handle: e.target.value })}
                  className="w-full px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 text-[11px] font-mono text-cobalt-ice"
                />
                <select
                  value={draft.activityLevel}
                  onChange={e => setDraft({ ...draft, activityLevel: e.target.value })}
                  className="w-full px-2 py-1 rounded-lg bg-obsidian-slate border border-white/20 text-[11px] text-white"
                >
                  <option>Sedentary (desk job)</option>
                  <option>Lightly Active (1-3x/wk)</option>
                  <option>Moderately Active (4-5x/wk)</option>
                  <option>Very Active (6-7x/wk)</option>
                </select>
              </div>
            ) : (
              <>
                <h3 className="text-base font-extrabold text-white">{draft.name}</h3>
                <p className="text-xs font-mono text-cobalt-ice">{draft.handle} · KRYO PRO</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{draft.activityLevel}</p>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 pt-3 border-t border-white/10 text-center font-mono">
          <div className="p-2 rounded-xl bg-white/[0.06]">
            <div className="text-[9px] text-slate-400">AGE</div>
            {editing ? (
              <input
                type="number"
                value={draft.age}
                onChange={e => setDraft({ ...draft, age: Number(e.target.value) })}
                className="w-full mt-0.5 bg-white/10 rounded text-center text-xs font-extrabold text-white"
              />
            ) : (
              <div className="text-xs font-extrabold text-white mt-0.5">{draft.age}y</div>
            )}
          </div>
          <div className="p-2 rounded-xl bg-white/[0.06]">
            <div className="text-[9px] text-slate-400">HEIGHT</div>
            {editing ? (
              <input
                type="number"
                value={draft.heightCm}
                onChange={e => setDraft({ ...draft, heightCm: Number(e.target.value) })}
                className="w-full mt-0.5 bg-white/10 rounded text-center text-xs font-extrabold text-white"
              />
            ) : (
              <div className="text-xs font-extrabold text-white mt-0.5">
                {displayHeight(draft.heightCm)}
              </div>
            )}
          </div>
          <div className="p-2 rounded-xl bg-white/[0.06]">
            <div className="text-[9px] text-slate-400">CURRENT</div>
            {editing ? (
              <input
                type="number"
                step="0.1"
                value={draft.weightKg}
                onChange={e => setDraft({ ...draft, weightKg: Number(e.target.value) })}
                className="w-full mt-0.5 bg-white/10 rounded text-center text-xs font-extrabold text-cobalt-ice"
              />
            ) : (
              <div className="text-xs font-extrabold text-cobalt-ice mt-0.5">
                {displayWeight(draft.weightKg)}
              </div>
            )}
          </div>
          <div className="p-2 rounded-xl bg-white/[0.06]">
            <div className="text-[9px] text-slate-400">TARGET</div>
            {editing ? (
              <input
                type="number"
                step="0.1"
                value={draft.targetWeightKg}
                onChange={e => setDraft({ ...draft, targetWeightKg: Number(e.target.value) })}
                className="w-full mt-0.5 bg-white/10 rounded text-center text-xs font-extrabold text-white"
              />
            ) : (
              <div className="text-xs font-extrabold text-white mt-0.5">
                {displayWeight(draft.targetWeightKg)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ZONE B: NUTRITION & MACRO TARGET RULES */}
      <div className="segment-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-obsidian">Daily Nutrition Targets</span>
          <span className="text-[11px] font-mono font-bold text-cobalt">Coached Mode</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
          <div className="p-2.5 rounded-xl bg-frost border border-slate-200 flex justify-between items-center gap-2">
            <span className="text-slate-500">Calories</span>
            {editing ? (
              <input
                type="number"
                value={draft.targetKcal}
                onChange={e => setDraft({ ...draft, targetKcal: Number(e.target.value) })}
                className="w-16 text-right px-1.5 py-0.5 rounded bg-white border border-slate-300 font-bold text-obsidian"
              />
            ) : (
              <strong className="text-obsidian">{draft.targetKcal.toLocaleString()} kcal</strong>
            )}
          </div>
          <div className="p-2.5 rounded-xl bg-frost border border-slate-200 flex justify-between items-center gap-2">
            <span className="text-slate-500">Protein</span>
            {editing ? (
              <input
                type="number"
                value={draft.targetProtein}
                onChange={e => setDraft({ ...draft, targetProtein: Number(e.target.value) })}
                className="w-14 text-right px-1.5 py-0.5 rounded bg-white border border-slate-300 font-bold text-cobalt"
              />
            ) : (
              <strong className="text-cobalt">
                {draft.targetProtein}g ({pPct}%)
              </strong>
            )}
          </div>
          <div className="p-2.5 rounded-xl bg-frost border border-slate-200 flex justify-between items-center gap-2">
            <span className="text-slate-500">Carbs</span>
            {editing ? (
              <input
                type="number"
                value={draft.targetCarbs}
                onChange={e => setDraft({ ...draft, targetCarbs: Number(e.target.value) })}
                className="w-14 text-right px-1.5 py-0.5 rounded bg-white border border-slate-300 font-bold text-obsidian"
              />
            ) : (
              <strong className="text-obsidian">
                {draft.targetCarbs}g ({cPct}%)
              </strong>
            )}
          </div>
          <div className="p-2.5 rounded-xl bg-frost border border-slate-200 flex justify-between items-center gap-2">
            <span className="text-slate-500">Fat</span>
            {editing ? (
              <input
                type="number"
                value={draft.targetFat}
                onChange={e => setDraft({ ...draft, targetFat: Number(e.target.value) })}
                className="w-14 text-right px-1.5 py-0.5 rounded bg-white border border-slate-300 font-bold text-obsidian"
              />
            ) : (
              <strong className="text-obsidian">
                {draft.targetFat}g ({fPct}%)
              </strong>
            )}
          </div>
        </div>
      </div>

      {/* ZONE C: INTEGRATIONS & PREFERENCES */}
      <div className="segment-card p-4 space-y-3">
        <span className="text-xs font-extrabold text-obsidian block">
          Connected Services &amp; Units
        </span>
        <div className="flex items-center justify-between py-1.5 border-b border-slate-100 text-xs">
          <div className="flex items-center gap-2.5">
            <i className="ph-duotone ph-heartbeat text-cobalt text-lg" />
            <span className="font-semibold text-obsidian">
              Apple Health / Google Health Connect
            </span>
          </div>
          <button
            onClick={toggleHealthSync}
            className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-bold ${
              draft.appleHealthSync ? 'bg-cobalt text-white' : 'bg-frost text-slate-500'
            }`}
          >
            {draft.appleHealthSync ? 'CONNECTED' : 'OFF'}
          </button>
        </div>
        <div className="flex items-center justify-between py-1 text-xs">
          <span className="font-semibold text-obsidian">Measurement Units</span>
          <button
            onClick={toggleUnits}
            className="font-mono text-xs text-cobalt font-bold hover:underline"
          >
            {draft.units}
          </button>
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
          <span className="font-semibold text-obsidian">App Version</span>
          <span className="font-mono text-xs font-bold text-slate-500">v{APP_VERSION}</span>
        </div>
      </div>
    </div>
  );
}
