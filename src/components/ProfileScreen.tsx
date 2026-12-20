import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Bell, Camera, Check, ChevronLeft, ChevronRight, Clock, Eye, EyeOff, LifeBuoy, Lock, LogOut, MessageCircle, Moon, Pencil, Plus, Send, Sparkles, Sun, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function renderCroppedAvatar(
  src: string,
  offsetX: number,
  offsetY: number,
  zoom: number,
  viewportSize = 220,
  outputSize = 256
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = outputSize;
      canvas.height = outputSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas unavailable'));
      const coverScale = Math.max(viewportSize / img.width, viewportSize / img.height);
      const scale = coverScale * zoom * (outputSize / viewportSize);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const ratio = outputSize / viewportSize;
      const dx = outputSize / 2 - drawW / 2 + offsetX * ratio;
      const dy = outputSize / 2 - drawH / 2 + offsetY * ratio;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, outputSize, outputSize);
      ctx.drawImage(img, dx, dy, drawW, drawH);
      resolve(canvas.toDataURL('image/jpeg', 0.84));
    };
    img.onerror = () => reject(new Error('Could not process image'));
    img.src = src;
  });
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function ProfileScreen({
  profile,
  hasPassword,
  onProfileUpdated,
  onPasswordSet,
  onLogout,
  onDeleteAccount,
  onToast
}: ProfileScreenProps) {
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [numForm, setNumForm] = useState({
    heightCm: String(profile.heightCm),
    weightKg: String(profile.weightKg),
    targetWeightKg: String(profile.targetWeightKg),
    targetKcal: String(profile.targetKcal),
    targetProtein: String(profile.targetProtein),
    targetCarbs: String(profile.targetCarbs),
    targetFat: String(profile.targetFat)
  });

  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [showPwForm, setShowPwForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  const [confirmModal, setConfirmModal] = useState<'logout' | 'delete' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return document.documentElement.classList.contains('dark');
    } catch {
      return false;
    }
  });
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    try {
      return typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    } catch {
      return 'unsupported';
    }
  });
  const [notifPrefs, setNotifPrefs] = useState<{
    supportAlerts: boolean;
    mealRemindersEnabled: boolean;
    reminders: Array<{ id: string; time: string; label: string }>;
  }>(() => {
    const fallback = {
      supportAlerts: true,
      mealRemindersEnabled: true,
      reminders: [
        { id: 'r-breakfast', time: '09:00', label: 'Breakfast' },
        { id: 'r-lunch', time: '14:00', label: 'Lunch' },
        { id: 'r-dinner', time: '19:30', label: 'Dinner' }
      ]
    };
    try {
      const raw = localStorage.getItem('nutricio_notifications_v1');
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        supportAlerts: parsed.supportAlerts !== false,
        mealRemindersEnabled: parsed.mealRemindersEnabled !== false,
        reminders: Array.isArray(parsed.reminders) ? parsed.reminders : fallback.reminders
      };
    } catch {
      return fallback;
    }
  });
  const [newReminderTime, setNewReminderTime] = useState('17:00');
  const [newReminderLabel, setNewReminderLabel] = useState('');
  const [showAddReminder, setShowAddReminder] = useState(false);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [editReminderTime, setEditReminderTime] = useState('09:00');
  const [editReminderLabel, setEditReminderLabel] = useState('');
  const [pushServerConfigured, setPushServerConfigured] = useState<boolean | null>(null);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportCategory, setSupportCategory] = useState('Bug Report');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportSending, setSupportSending] = useState(false);
  const [supportTickets, setSupportTickets] = useState<
    Array<{
      id: string;
      category: string;
      message: string;
      appVersion: string;
      status: string;
      adminReply: string | null;
      repliedAt: string | null;
      createdAt: string;
    }>
  >([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [supportTab, setSupportTab] = useState<'report' | 'admin'>('report');
  const [adminTickets, setAdminTickets] = useState<
    Array<{
      id: string;
      userName: string;
      userEmail: string;
      category: string;
      message: string;
      appVersion: string;
      deviceInfo: string;
      status: string;
      adminReply: string | null;
      repliedAt: string | null;
      createdAt: string;
    }>
  >([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [activeChatTicket, setActiveChatTicket] = useState<{
    id: string;
    category: string;
    message: string;
    status: string;
    userName?: string;
    userEmail?: string;
    asAdmin: boolean;
  } | null>(null);
  const [chatMessages, setChatMessages] = useState<
    Array<{
      id: string;
      senderRole: 'user' | 'admin';
      senderName: string;
      text: string;
      createdAt: string;
    }>
  >([]);
  const [chatDraft, setChatDraft] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const supportChatEndRef = useRef<HTMLDivElement | null>(null);

  // Live polling for active support chat thread (every 2.5s while visible)
  useEffect(() => {
    if (!supportOpen || !activeChatTicket) return;
    const ticketId = activeChatTicket.id;
    const poll = () => {
      if (document.hidden) return;
      kryoApi
        .getSupportMessages(ticketId)
        .then(res => {
          setChatMessages(prev => {
            const next = res.items || [];
            if (prev.length === next.length && prev[prev.length - 1]?.id === next[next.length - 1]?.id) {
              return prev;
            }
            const newest = next[next.length - 1];
            const isFromOther =
              newest &&
              (activeChatTicket.asAdmin
                ? newest.senderRole === 'user'
                : newest.senderRole === 'admin');
            if (
              prev.length > 0 &&
              isFromOther &&
              notifPrefs.supportAlerts &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              try {
                new Notification(`${newest.senderName} · Support`, {
                  body: newest.text.slice(0, 120),
                  icon: '/icons/icon-192.png'
                });
              } catch {
                // ignore notification errors
              }
            }
            return next;
          });
        })
        .catch(() => {});
    };
    const timer = window.setInterval(poll, 2500);
    return () => window.clearInterval(timer);
  }, [supportOpen, activeChatTicket, notifPrefs.supportAlerts]);

  function getUserTimezone(): string {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }

  function updateNotifPrefs(next: typeof notifPrefs) {
    setNotifPrefs(next);
    try {
      localStorage.setItem('nutricio_notifications_v1', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    kryoApi
      .saveNotificationPrefs({
        supportAlerts: next.supportAlerts,
        mealRemindersEnabled: next.mealRemindersEnabled,
        reminders: next.reminders,
        timezone: getUserTimezone()
      })
      .catch(() => {});
  }

  async function openNotifications() {
    setNotificationsOpen(true);
    setEditingReminderId(null);
    setShowAddReminder(false);
    try {
      const [keyInfo, serverPrefs] = await Promise.all([
        kryoApi.getPushPublicKey().catch(() => ({ configured: false, publicKey: null })),
        kryoApi.getNotificationPrefs().catch(() => null)
      ]);
      setPushServerConfigured(keyInfo.configured);
      if (serverPrefs) {
        const merged = {
          supportAlerts: serverPrefs.supportAlerts,
          mealRemindersEnabled: serverPrefs.mealRemindersEnabled,
          reminders: serverPrefs.reminders
        };
        setNotifPrefs(merged);
        try {
          localStorage.setItem('nutricio_notifications_v1', JSON.stringify(merged));
        } catch {
          // ignore
        }
      }
      if ('serviceWorker' in navigator && 'PushManager' in window) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        setPushSubscribed(Boolean(sub));
      }
    } catch {
      // ignore
    }
  }

  async function subscribeDeviceToPush(): Promise<boolean> {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;
    const keyInfo = await kryoApi.getPushPublicKey();
    setPushServerConfigured(keyInfo.configured);
    if (!keyInfo.configured || !keyInfo.publicKey) return false;
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyInfo.publicKey)
      });
    }
    await kryoApi.subscribePush(sub.toJSON());
    setPushSubscribed(true);
    // Make sure server also has our latest reminder schedule & timezone
    await kryoApi.saveNotificationPrefs({
      ...notifPrefs,
      timezone: getUserTimezone()
    });
    return true;
  }

  async function requestNotificationPermission() {
    if (typeof Notification === 'undefined') {
      onToast('Notifications are not supported on this browser');
      return;
    }
    setPushBusy(true);
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
      if (result === 'granted') {
        const subscribed = await subscribeDeviceToPush().catch(() => false);
        if (subscribed) {
          onToast('Background push enabled');
        } else {
          onToast('Notifications enabled');
          new Notification('Nutricio Notifications On', {
            body: 'You will get meal reminders and support replies here.',
            icon: '/icons/icon-192.png'
          });
        }
      } else if (result === 'denied') {
        onToast('Notifications blocked in browser settings');
      }
    } catch {
      onToast('Could not enable notifications');
    } finally {
      setPushBusy(false);
    }
  }

  async function handleTestPush() {
    setPushBusy(true);
    try {
      if (pushServerConfigured && pushSubscribed) {
        const res = await kryoApi.sendTestPush();
        onToast(res.ok ? 'Test push sent!' : 'No active push device found');
      } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification('Nutricio Test', {
          body: 'Notifications are working on this device.',
          icon: '/icons/icon-192.png'
        });
        onToast('Local test notification sent');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not send test notification');
    } finally {
      setPushBusy(false);
    }
  }

  function handleAddReminder() {
    const cleanTime = newReminderTime.trim();
    const cleanLabel = newReminderLabel.trim() || 'Meal check-in';
    if (!/^\d{2}:\d{2}$/.test(cleanTime)) {
      onToast('Pick a valid time');
      return;
    }
    const next = {
      ...notifPrefs,
      reminders: [
        ...notifPrefs.reminders,
        { id: `r-${Date.now()}`, time: cleanTime, label: cleanLabel.slice(0, 32) }
      ].sort((a, b) => a.time.localeCompare(b.time))
    };
    updateNotifPrefs(next);
    setNewReminderLabel('');
    setShowAddReminder(false);
    onToast('Reminder added');
  }

  function startEditReminder(r: { id: string; time: string; label: string }) {
    setEditingReminderId(r.id);
    setEditReminderTime(r.time);
    setEditReminderLabel(r.label);
  }

  function saveEditReminder() {
    if (!editingReminderId) return;
    const cleanTime = editReminderTime.trim();
    const cleanLabel = editReminderLabel.trim() || 'Meal check-in';
    if (!/^\d{2}:\d{2}$/.test(cleanTime)) {
      onToast('Pick a valid time');
      return;
    }
    const next = {
      ...notifPrefs,
      reminders: notifPrefs.reminders
        .map(r =>
          r.id === editingReminderId
            ? { ...r, time: cleanTime, label: cleanLabel.slice(0, 32) }
            : r
        )
        .sort((a, b) => a.time.localeCompare(b.time))
    };
    updateNotifPrefs(next);
    setEditingReminderId(null);
    onToast('Reminder updated');
  }

  function handleRemoveReminder(id: string) {
    if (editingReminderId === id) setEditingReminderId(null);
    updateNotifPrefs({
      ...notifPrefs,
      reminders: notifPrefs.reminders.filter(r => r.id !== id)
    });
    onToast('Reminder removed');
  }

  // Auto-scroll smoothly when new support messages arrive
  useEffect(() => {
    if (activeChatTicket && supportChatEndRef.current) {
      supportChatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages.length, activeChatTicket]);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropOffset, setCropOffset] = useState({ x: 0, y: 0 });
  const [savingCrop, setSavingCrop] = useState(false);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(profile);
    setNumForm({
      heightCm: String(profile.heightCm),
      weightKg: String(profile.weightKg),
      targetWeightKg: String(profile.targetWeightKg),
      targetKcal: String(profile.targetKcal),
      targetProtein: String(profile.targetProtein),
      targetCarbs: String(profile.targetCarbs),
      targetFat: String(profile.targetFat)
    });
  }, [profile]);

  function openEdit() {
    setDraft(profile);
    setNumForm({
      heightCm: String(profile.heightCm),
      weightKg: String(profile.weightKg),
      targetWeightKg: String(profile.targetWeightKg),
      targetKcal: String(profile.targetKcal),
      targetProtein: String(profile.targetProtein),
      targetCarbs: String(profile.targetCarbs),
      targetFat: String(profile.targetFat)
    });
    setShowPwForm(false);
    setPwError(null);
    setEditOpen(true);
  }

  function parseField(val: string, fallback: number): number {
    const cleaned = val.trim().replace(',', '.');
    if (!cleaned) return fallback;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : fallback;
  }

  async function saveProfile() {
    setSaving(true);
    try {
      const payload: Partial<UserProfile> = {
        ...draft,
        heightCm: parseField(numForm.heightCm, profile.heightCm),
        weightKg: parseField(numForm.weightKg, profile.weightKg),
        targetWeightKg: parseField(numForm.targetWeightKg, profile.targetWeightKg),
        targetKcal: Math.round(parseField(numForm.targetKcal, profile.targetKcal)),
        targetProtein: Math.round(parseField(numForm.targetProtein, profile.targetProtein)),
        targetCarbs: Math.round(parseField(numForm.targetCarbs, profile.targetCarbs)),
        targetFat: Math.round(parseField(numForm.targetFat, profile.targetFat))
      };
      const updated = await kryoApi.updateUserProfile(payload);
      onProfileUpdated(updated);
      setEditOpen(false);
      onToast('Profile saved');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save profile');
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setCropZoom(1);
      setCropOffset({ x: 0, y: 0 });
      setCropSrc(dataUrl);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not open photo');
    } finally {
      e.target.value = '';
    }
  }

  async function handleSaveCroppedAvatar() {
    if (!cropSrc) return;
    setSavingCrop(true);
    try {
      const cropped = await renderCroppedAvatar(cropSrc, cropOffset.x, cropOffset.y, cropZoom);
      setDraft(prev => ({ ...prev, avatarUrl: cropped }));
      const updated = await kryoApi.updateUserProfile({ avatarUrl: cropped });
      onProfileUpdated(updated);
      setCropSrc(null);
      onToast('Profile photo updated');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save photo');
    } finally {
      setSavingCrop(false);
    }
  }

  async function handleRemoveAvatar() {
    try {
      setDraft(prev => ({ ...prev, avatarUrl: null }));
      const updated = await kryoApi.updateUserProfile({ avatarUrl: null });
      onProfileUpdated(updated);
      onToast('Profile photo removed');
    } catch {
      onToast('Could not remove photo');
    }
  }

  function toggleDarkMode() {
    const next = !darkMode;
    const color = next ? '#0B0F19' : '#F6F7FB';
    setDarkMode(next);
    document.documentElement.classList.toggle('dark', next);
    document.documentElement.style.backgroundColor = color;
    document.documentElement.style.colorScheme = next ? 'dark' : 'light';
    document.body.style.backgroundColor = color;
    document.body.style.colorScheme = next ? 'dark' : 'light';
    try {
      localStorage.setItem('nutricio_theme', next ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
    // Replace theme-color meta node so Android Chrome immediately repaints the system nav/status bars
    const oldMeta = document.getElementById('theme-color-meta');
    if (oldMeta) oldMeta.remove();
    const newMeta = document.createElement('meta');
    newMeta.id = 'theme-color-meta';
    newMeta.name = 'theme-color';
    newMeta.content = color;
    document.head.appendChild(newMeta);

    const csMeta = document.getElementById('color-scheme-meta') as HTMLMetaElement | null;
    if (csMeta) {
      csMeta.content = next ? 'dark' : 'light';
    }
    const iosMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]') as HTMLMetaElement | null;
    if (iosMeta) {
      iosMeta.content = next ? 'black-translucent' : 'default';
    }
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: next ? Style.Dark : Style.Light }).catch(() => {});
      StatusBar.setBackgroundColor({ color }).catch(() => {});
    }
    onToast(next ? 'Dark mode enabled' : 'Light mode enabled');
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
    const weight = Math.max(30, parseField(numForm.weightKg, profile.weightKg || 70));
    const height = Math.max(120, parseField(numForm.heightCm, profile.heightCm || 175));
    const bmr = 10 * weight + 6.25 * height - 5 * age + 5;
    const tdee = Math.round(bmr * getActivityMultiplier(draft.activityLevel));
    const goalWeight = parseField(numForm.targetWeightKg, weight);
    const delta = goalWeight < weight - 0.5 ? -400 : goalWeight > weight + 0.5 ? 250 : 0;
    const targetKcal = Math.max(1200, Math.round((tdee + delta) / 10) * 10);
    const targetProtein = Math.round(weight * 2.0);
    const targetFat = Math.round((targetKcal * 0.25) / 9);
    const targetCarbs = Math.max(
      50,
      Math.round((targetKcal - targetProtein * 4 - targetFat * 9) / 4)
    );
    setDraft({ ...draft, age, tdeeKcal: tdee });
    setNumForm(prev => ({
      ...prev,
      targetKcal: String(targetKcal),
      targetProtein: String(targetProtein),
      targetCarbs: String(targetCarbs),
      targetFat: String(targetFat)
    }));
    onToast(`Calculated ${targetKcal.toLocaleString()} kcal`);
  }

  function discardPasswordForm() {
    setShowPwForm(false);
    setCurrentPassword('');
    setNewPassword('');
    setShowCurrentPw(false);
    setShowNewPw(false);
    setPwError(null);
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
      discardPasswordForm();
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

  const Avatar = ({ size = 'w-14 h-14 text-lg' }: { size?: string }) =>
    draft.avatarUrl ? (
      <img
        src={draft.avatarUrl}
        alt={draft.name}
        className={`${size} rounded-full object-cover shrink-0 shadow-sm border border-white`}
      />
    ) : (
      <div
        className={`${size} rounded-full bg-gradient-to-br from-cobalt to-cyan-400 text-white flex items-center justify-center font-extrabold shrink-0 shadow-sm`}
      >
        {initials || 'KR'}
      </div>
    );

  function openSupport() {
    setSupportOpen(true);
    setSupportTab('report');
    kryoApi
      .getSupportTickets()
      .then(res => {
        setSupportTickets(res.items || []);
        setIsAdmin(Boolean(res.isAdmin));
        if (res.isAdmin) {
          kryoApi
            .getAdminSupportTickets()
            .then(a => setAdminTickets(a.items || []))
            .catch(() => {});
        }
      })
      .catch(() => {});
  }

  async function openTicketChat(
    ticket: { id: string; category: string; message: string; status: string; userName?: string; userEmail?: string },
    asAdmin: boolean
  ) {
    setActiveChatTicket({ ...ticket, asAdmin });
    setChatMessages([]);
    setChatDraft('');
    try {
      const res = await kryoApi.getSupportMessages(ticket.id);
      setChatMessages(res.items || []);
    } catch {
      onToast('Could not load chat');
    }
  }

  async function handleSendChatMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!activeChatTicket || !chatDraft.trim() || chatSending) return;
    const text = chatDraft.trim();
    setChatSending(true);
    setChatDraft('');
    try {
      const res = await kryoApi.sendSupportMessage(activeChatTicket.id, text, activeChatTicket.asAdmin);
      setChatMessages(prev => [...prev, res.item]);
      setActiveChatTicket(prev => (prev ? { ...prev, status: res.status } : null));
      setSupportTickets(prev =>
        prev.map(t => (t.id === activeChatTicket.id ? { ...t, status: res.status, adminReply: res.item.senderRole === 'admin' ? text : t.adminReply } : t))
      );
      setAdminTickets(prev =>
        prev.map(t => (t.id === activeChatTicket.id ? { ...t, status: res.status, adminReply: res.item.senderRole === 'admin' ? text : t.adminReply } : t))
      );
    } catch {
      setChatDraft(text);
      onToast('Could not send message');
    } finally {
      setChatSending(false);
    }
  }

  async function handleDeleteTicket(ticketId: string) {
    try {
      await kryoApi.deleteSupportTicket(ticketId);
      setSupportTickets(prev => prev.filter(t => t.id !== ticketId));
      setAdminTickets(prev => prev.filter(t => t.id !== ticketId));
      if (activeChatTicket?.id === ticketId) setActiveChatTicket(null);
      onToast('Report deleted');
    } catch {
      onToast('Could not delete report');
    }
  }

  async function handleAdminReply(ticketId: string, status: 'answered' | 'resolved') {
    const reply = (replyDrafts[ticketId] || '').trim();
    if (!reply && status === 'answered') {
      onToast('Write a reply first');
      return;
    }
    setReplyingId(ticketId);
    try {
      const res = await kryoApi.replyAdminSupportTicket(ticketId, { reply, status });
      setAdminTickets(prev =>
        prev.map(t =>
          t.id === ticketId
            ? { ...t, adminReply: res.adminReply, repliedAt: res.repliedAt, status: res.status }
            : t
        )
      );
      setSupportTickets(prev =>
        prev.map(t =>
          t.id === ticketId
            ? { ...t, adminReply: res.adminReply, repliedAt: res.repliedAt, status: res.status }
            : t
        )
      );
      setReplyDrafts(prev => ({ ...prev, [ticketId]: '' }));
      onToast(status === 'resolved' ? 'Marked resolved' : 'Reply sent');
    } catch {
      onToast('Could not send reply');
    } finally {
      setReplyingId(null);
    }
  }

  async function handleSubmitSupport(e: React.FormEvent) {
    e.preventDefault();
    const msg = supportMessage.trim();
    if (msg.length < 5) {
      onToast('Please describe the issue (at least 5 characters)');
      return;
    }
    setSupportSending(true);
    try {
      const info = `${window.innerWidth}x${window.innerHeight} · ${navigator.userAgent.slice(0, 120)}`;
      const res = await kryoApi.submitSupportTicket({
        category: supportCategory,
        message: msg,
        appVersion: APP_VERSION,
        deviceInfo: info
      });
      setSupportTickets(prev => [res.item, ...prev]);
      setSupportMessage('');
      onToast('Report sent — thank you!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not send report');
    } finally {
      setSupportSending(false);
    }
  }

  // Full-screen animated Support Chat (portaled so it never overlaps navbar or clips)
  if (supportOpen && activeChatTicket) {
    return createPortal(
      <div className="fixed inset-0 z-[80] bg-frost flex justify-center">
        <div className="ios-sheet-spring w-full max-w-[412px] h-[100dvh] flex flex-col bg-frost shadow-2xl">
          <div className="px-4 pt-3 pb-2.5 flex items-center justify-between border-b border-slate-200/70 bg-frost shrink-0">
            <button
              type="button"
              onClick={() => setActiveChatTicket(null)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-slate-900/8 shadow-xs text-xs font-bold text-obsidian active:scale-95 transition"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <div className="text-center min-w-0 px-2 flex-1">
              <div className="text-[13.5px] font-extrabold text-obsidian truncate">
                {activeChatTicket.asAdmin
                  ? activeChatTicket.userName || 'User'
                  : 'Support Chat'}
              </div>
              <div className="text-[10px] font-semibold text-slate-400 truncate capitalize">
                {activeChatTicket.category} · {activeChatTicket.status}
              </div>
            </div>
            {activeChatTicket.asAdmin && activeChatTicket.status !== 'resolved' ? (
              <button
                type="button"
                onClick={() => handleAdminReply(activeChatTicket.id, 'resolved')}
                className="px-2.5 py-1.5 rounded-full bg-emerald-50 text-emerald-600 text-[10.5px] font-bold active:scale-95 transition shrink-0"
              >
                Resolve
              </button>
            ) : (
              <div className="w-14 shrink-0" />
            )}
          </div>

          {/* Pinned Ticket Topic Header Card */}
          <div className="px-4 pt-2.5 pb-2 shrink-0 bg-frost">
            <div className="rounded-2xl bg-white border border-slate-200/70 px-3.5 py-2.5 shadow-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-cobalt">
                  {activeChatTicket.category}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold capitalize ${
                    activeChatTicket.status === 'resolved'
                      ? 'bg-emerald-50 text-emerald-600'
                      : activeChatTicket.status === 'answered'
                        ? 'bg-cobalt-soft text-cobalt'
                        : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {activeChatTicket.status}
                </span>
              </div>
              <p className="text-[12px] font-semibold text-obsidian leading-snug line-clamp-3">
                {activeChatTicket.message}
              </p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto phone-scroll px-4 py-3 space-y-2.5">
            {chatMessages.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No messages yet. Start the conversation below.
              </div>
            ) : (
              chatMessages.map(msg => {
                const isMine = activeChatTicket.asAdmin
                  ? msg.senderRole === 'admin'
                  : msg.senderRole === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`chat-bubble-in flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <span className="text-[9.5px] font-semibold text-slate-400 px-2 mb-0.5">
                      {msg.senderName}
                    </span>
                    <div
                      className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-[13px] leading-relaxed whitespace-pre-line shadow-xs ${
                        isMine
                          ? 'bg-cobalt text-white rounded-br-md'
                          : 'bg-white text-obsidian rounded-bl-md'
                      }`}
                    >
                      {msg.text}
                    </div>
                    <span className="text-[9px] text-slate-400 px-2 mt-0.5 tabular-nums">
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                );
              })
            )}

            {chatSending && (
              <div className="chat-bubble-in flex items-start">
                <div className="px-4 py-3 rounded-2xl rounded-bl-md bg-white shadow-xs flex items-center gap-1.5">
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-slate-400" />
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-slate-400" />
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-slate-400" />
                </div>
              </div>
            )}
            <div ref={supportChatEndRef} />
          </div>

          <form
            onSubmit={handleSendChatMessage}
            className="px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-200/70 bg-frost flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={chatDraft}
              onChange={e => setChatDraft(e.target.value)}
              placeholder={activeChatTicket.asAdmin ? 'Reply as Support...' : 'Write a message...'}
              className="flex-1 px-4 py-2.5 rounded-full bg-white text-[13px] font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30 shadow-xs"
            />
            <button
              type="submit"
              disabled={chatSending || !chatDraft.trim()}
              className="w-10 h-10 rounded-full bg-cobalt text-white flex items-center justify-center shrink-0 shadow-sm active:scale-90 transition disabled:opacity-45"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>,
      document.body
    );
  }

  // Full-screen animated Notifications settings page
  if (notificationsOpen) {
    const isEnabled = notifPermission === 'granted';
    const statusLabel =
      pushSubscribed && isEnabled
        ? 'Background On'
        : isEnabled
          ? 'Enabled'
          : notifPermission === 'denied'
            ? 'Blocked'
            : notifPermission === 'unsupported'
              ? 'Unavailable'
              : 'Off';
    const statusCls =
      isEnabled
        ? 'bg-emerald-50 text-emerald-600'
        : notifPermission === 'denied'
          ? 'bg-rose-50 text-rose-600'
          : 'bg-slate-100 text-slate-500';
    return (
      <div className="edit-page-enter p-4 pb-8 space-y-4 bg-frost min-h-full">
        <div className="flex items-center justify-between pt-0.5">
          <button
            type="button"
            onClick={() => setNotificationsOpen(false)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-slate-900/8 shadow-xs text-xs font-bold text-obsidian active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <h2 className="text-[17px] font-extrabold text-obsidian">Notifications</h2>
          <div className="w-16" />
        </div>

        {/* Push Status Hero Card */}
        <div className="segment-card p-4 space-y-3.5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cobalt to-cyan-400 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Bell className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[14px] font-extrabold text-obsidian">Push Alerts</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${statusCls}`}>
                  {statusLabel}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                {pushSubscribed && isEnabled
                  ? 'Delivered even when Nutricio is closed.'
                  : pushServerConfigured === false && isEnabled
                    ? 'In-app alerts on. Add VAPID keys on Render for closed-app push.'
                    : 'Get meal reminders & live support replies.'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isEnabled || (pushServerConfigured && !pushSubscribed) ? (
              <button
                type="button"
                disabled={pushBusy || notifPermission === 'unsupported'}
                onClick={requestNotificationPermission}
                className="flex-1 py-2.5 rounded-full bg-cobalt text-white text-xs font-bold active:scale-95 transition shadow-xs disabled:opacity-50"
              >
                {pushBusy
                  ? 'Enabling...'
                  : isEnabled && pushServerConfigured && !pushSubscribed
                    ? 'Enable Background Push'
                    : 'Enable Notifications'}
              </button>
            ) : (
              <button
                type="button"
                disabled={pushBusy}
                onClick={handleTestPush}
                className="flex-1 py-2.5 rounded-full bg-cobalt-soft text-cobalt text-xs font-bold active:scale-95 transition disabled:opacity-50"
              >
                {pushBusy ? 'Sending...' : 'Send Test Notification'}
              </button>
            )}
          </div>
        </div>

        {/* Alert Preferences */}
        <div className="space-y-1.5">
          <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Preferences
          </div>
          <div className="segment-card divide-y divide-slate-100 overflow-hidden">
            <button
              type="button"
              onClick={() =>
                updateNotifPrefs({ ...notifPrefs, supportAlerts: !notifPrefs.supportAlerts })
              }
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 active:bg-frost transition text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13.5px] font-bold text-obsidian">Support &amp; Chat</div>
                  <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                    Alert when support or a user replies
                  </div>
                </div>
              </div>
              <span
                className={`w-11 h-6 rounded-full p-0.5 transition flex items-center shrink-0 ${
                  notifPrefs.supportAlerts ? 'bg-cobalt justify-end' : 'bg-slate-200 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                updateNotifPrefs({
                  ...notifPrefs,
                  mealRemindersEnabled: !notifPrefs.mealRemindersEnabled
                })
              }
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 active:bg-frost transition text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13.5px] font-bold text-obsidian">Meal Reminders</div>
                  <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                    Gentle daily nudges to log food
                  </div>
                </div>
              </div>
              <span
                className={`w-11 h-6 rounded-full p-0.5 transition flex items-center shrink-0 ${
                  notifPrefs.mealRemindersEnabled
                    ? 'bg-cobalt justify-end'
                    : 'bg-slate-200 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </span>
            </button>
          </div>
        </div>

        {/* Daily Meal Reminders (iOS Alarm-style with Edit & Delete) */}
        <div className="space-y-2">
          <div className="px-2 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Daily Schedule ({notifPrefs.reminders.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setShowAddReminder(v => !v);
                setEditingReminderId(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cobalt-soft text-cobalt text-[11px] font-bold active:scale-95 transition"
            >
              {showAddReminder ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3 stroke-[2.5]" />}
              <span>{showAddReminder ? 'Close' : 'Add'}</span>
            </button>
          </div>

          {showAddReminder && (
            <div className="segment-card p-3.5 space-y-2.5 ios-modal-pop">
              <div className="text-[11px] font-bold uppercase tracking-wider text-cobalt px-0.5">
                New Reminder
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={newReminderTime}
                  onChange={e => setNewReminderTime(e.target.value)}
                  className="px-3 py-2.5 rounded-2xl bg-frost text-[13px] font-extrabold text-obsidian tabular-nums focus:outline-none focus:ring-2 focus:ring-cobalt/30 shrink-0"
                />
                <input
                  type="text"
                  maxLength={32}
                  value={newReminderLabel}
                  onChange={e => setNewReminderLabel(e.target.value)}
                  placeholder="Label (e.g. Afternoon Snack)"
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-2xl bg-frost text-[13px] font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddReminder(false)}
                  className="py-2 rounded-full bg-frost text-slate-600 text-xs font-bold active:scale-95 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddReminder}
                  className="py-2 rounded-full bg-cobalt text-white text-xs font-bold active:scale-95 transition shadow-xs"
                >
                  Add Reminder
                </button>
              </div>
            </div>
          )}

          {notifPrefs.reminders.length === 0 ? (
            <div className="segment-card p-6 text-center space-y-1.5">
              <Clock className="w-6 h-6 text-slate-300 mx-auto" />
              <div className="text-xs font-bold text-slate-500">No reminders scheduled</div>
              <div className="text-[11px] text-slate-400">Tap Add above to create one.</div>
            </div>
          ) : (
            <div className="space-y-2">
              {notifPrefs.reminders.map(r => {
                const isEditing = editingReminderId === r.id;
                return (
                  <div
                    key={r.id}
                    className={`segment-card p-3.5 transition ${
                      !notifPrefs.mealRemindersEnabled ? 'opacity-55' : ''
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="time"
                            value={editReminderTime}
                            onChange={e => setEditReminderTime(e.target.value)}
                            className="px-3 py-2 rounded-xl bg-frost text-[13px] font-extrabold text-obsidian tabular-nums focus:outline-none focus:ring-2 focus:ring-cobalt/30 shrink-0"
                          />
                          <input
                            type="text"
                            maxLength={32}
                            value={editReminderLabel}
                            onChange={e => setEditReminderLabel(e.target.value)}
                            placeholder="Reminder label"
                            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-frost text-[13px] font-semibold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingReminderId(null)}
                            className="px-3.5 py-1.5 rounded-full bg-frost text-slate-600 text-[11.5px] font-bold active:scale-95 transition"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={saveEditReminder}
                            className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-cobalt text-white text-[11.5px] font-bold active:scale-95 transition shadow-xs"
                          >
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="px-3 py-2 rounded-2xl bg-cobalt-soft text-cobalt text-[15px] font-extrabold tabular-nums tracking-tight shrink-0">
                            {r.time}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[14px] font-extrabold text-obsidian truncate">
                              {r.label}
                            </div>
                            <div className="text-[10.5px] font-semibold text-slate-400">
                              Every day
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditReminder(r)}
                            aria-label="Edit reminder"
                            className="w-8 h-8 rounded-full bg-frost text-slate-600 flex items-center justify-center active:scale-90 transition"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveReminder(r.id)}
                            aria-label="Remove reminder"
                            className="w-8 h-8 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center active:scale-90 transition"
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
        </div>
      </div>
    );
  }

  if (supportOpen) {
    const categories = ['Bug Report', 'Feature Request', 'Food Data', 'Account', 'Other'];
    return (
      <div className="edit-page-enter p-4 pb-8 space-y-4 bg-frost min-h-full">
        <div className="flex items-center justify-between pt-0.5">
          <button
            type="button"
            onClick={() => setSupportOpen(false)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-slate-900/8 shadow-xs text-xs font-bold text-obsidian active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <h2 className="text-[17px] font-extrabold text-obsidian">Help Center</h2>
          <div className="w-16" />
        </div>

        {/* Friendly intro banner */}
        <div className="segment-card p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <LifeBuoy className="w-5 h-5 stroke-[2.1]" />
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-extrabold text-obsidian">
              How can we help?
            </div>
            <div className="text-[11px] text-slate-400 leading-snug">
              Report bugs, request foods, or chat directly with support.
            </div>
          </div>
        </div>

        {isAdmin && (
          <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-white shadow-xs border border-slate-900/5">
            <button
              type="button"
              onClick={() => setSupportTab('report')}
              className={`py-2 rounded-full text-xs font-bold transition ${
                supportTab === 'report' ? 'bg-cobalt text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              My Reports
            </button>
            <button
              type="button"
              onClick={() => setSupportTab('admin')}
              className={`py-2 rounded-full text-xs font-bold transition ${
                supportTab === 'admin' ? 'bg-cobalt text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              Admin Inbox ({adminTickets.filter(t => t.status === 'open').length})
            </button>
          </div>
        )}

        {supportTab === 'admin' && isAdmin ? (
          <div className="space-y-3">
            {adminTickets.length === 0 ? (
              <div className="segment-card p-7 text-center space-y-1">
                <MessageCircle className="w-6 h-6 text-slate-300 mx-auto" />
                <div className="text-xs font-bold text-slate-500">Inbox is empty</div>
                <div className="text-[11px] text-slate-400">New user reports will show up here.</div>
              </div>
            ) : (
              adminTickets.map(t => (
                <div key={t.id} className="segment-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-extrabold text-obsidian truncate">
                        {t.userName}
                      </div>
                      <div className="text-[10.5px] font-semibold text-slate-400 truncate mt-0.5">
                        {t.userEmail || 'No email'} · {t.category}
                        {t.appVersion ? ` · v${t.appVersion}` : ''}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize shrink-0 ${
                        t.status === 'resolved'
                          ? 'bg-emerald-50 text-emerald-600'
                          : t.status === 'answered'
                            ? 'bg-cobalt-soft text-cobalt'
                            : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>

                  <div className="p-3 rounded-2xl bg-frost text-[12.5px] text-obsidian leading-relaxed whitespace-pre-line">
                    {t.message}
                  </div>

                  {t.adminReply && (
                    <div className="p-3 rounded-2xl bg-cobalt-soft/80 text-[12px] text-obsidian">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-cobalt mb-0.5">
                        Latest Reply
                      </div>
                      {t.adminReply}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openTicketChat(t, true)}
                      className="flex-1 py-2.5 rounded-full bg-cobalt text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Open Chat</span>
                    </button>
                    {t.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => handleAdminReply(t.id, 'resolved')}
                        className="px-3.5 py-2.5 rounded-full bg-emerald-50 text-emerald-600 text-[11.5px] font-bold active:scale-95 transition shrink-0"
                      >
                        Resolve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteTicket(t.id)}
                      aria-label="Delete ticket"
                      className="w-9 h-9 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center active:scale-90 transition shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
        <>
        <form onSubmit={handleSubmitSupport} className="segment-card p-4 space-y-3.5">
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-0.5">
              Topic
            </div>
            <div className="flex flex-wrap gap-1.5">
              {categories.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSupportCategory(cat)}
                  className={`px-3 py-1.5 rounded-full text-[11.5px] font-bold transition active:scale-95 ${
                    supportCategory === cat
                      ? 'bg-cobalt text-white shadow-xs'
                      : 'bg-frost text-slate-600'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Describe the issue
              </span>
              <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                {supportMessage.length}/1500
              </span>
            </div>
            <textarea
              rows={4}
              maxLength={1500}
              value={supportMessage}
              onChange={e => setSupportMessage(e.target.value)}
              placeholder="Tell us what happened, which screen you were on, or what we should improve..."
              className="w-full p-3.5 rounded-2xl bg-frost text-[13px] font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30 resize-none leading-relaxed"
            />
          </label>

          <button
            type="submit"
            disabled={supportSending || supportMessage.trim().length < 5}
            className="w-full py-3 rounded-full bg-cobalt text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm active:scale-95 transition disabled:opacity-45"
          >
            <Send className="w-4 h-4" />
            <span>{supportSending ? 'Sending...' : 'Send Report'}</span>
          </button>
        </form>

        {supportTickets.length > 0 && (
          <div className="space-y-2">
            <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Your Reports ({supportTickets.length})
            </div>
            <div className="space-y-2.5">
              {supportTickets.map(t => (
                <div key={t.id} className="segment-card p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-extrabold text-obsidian">{t.category}</div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        {new Date(t.createdAt).toLocaleDateString()} ·{' '}
                        {new Date(t.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                        {t.appVersion ? ` · v${t.appVersion}` : ''}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize shrink-0 ${
                        t.status === 'resolved'
                          ? 'bg-emerald-50 text-emerald-600'
                          : t.status === 'answered'
                            ? 'bg-cobalt-soft text-cobalt'
                            : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-obsidian/90 leading-relaxed whitespace-pre-line">
                    {t.message}
                  </p>
                  {t.adminReply && (
                    <div className="p-2.5 rounded-xl bg-cobalt-soft/80 text-xs text-obsidian space-y-0.5">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-cobalt">
                        Support Reply
                      </div>
                      <p className="leading-relaxed whitespace-pre-line">{t.adminReply}</p>
                    </div>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openTicketChat(t, false)}
                      className="flex-1 py-2 rounded-full bg-cobalt-soft text-cobalt text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Open Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTicket(t.id)}
                      aria-label="Delete report"
                      className="w-9 h-9 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center active:scale-90 transition shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        </>
        )}
      </div>
    );
  }

  // Full-screen animated Edit Profile view
  if (editOpen) {
    return (
      <div className="edit-page-enter p-4 pb-6 space-y-4 bg-frost min-h-full">
        <div className="flex items-center justify-between pt-0.5">
          <button
            onClick={() => {
              setDraft(profile);
              setEditOpen(false);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-slate-900/8 shadow-xs text-xs font-bold text-obsidian active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <h2 className="text-[17px] font-extrabold text-obsidian">Edit Profile</h2>
          <button
            disabled={saving}
            onClick={saveProfile}
            className="px-4 py-1.5 rounded-full bg-cobalt text-white shadow-xs text-xs font-bold active:scale-95 transition disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>

        {/* Profile Photo */}
        <div className="segment-card p-4 flex items-center gap-3.5">
          <Avatar size="w-16 h-16 text-xl" />
          <div className="flex-1 space-y-1.5">
            <div className="text-xs font-extrabold text-obsidian">Profile Photo</div>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="liquid-glass-btn px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 active:scale-95 transition"
              >
                <Camera className="w-3 h-3" />
                <span>{draft.avatarUrl ? 'Change' : 'Upload'}</span>
              </button>
              {draft.avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  className="px-3 py-1 rounded-full bg-rose-50 text-rose-600 text-[11px] font-bold active:scale-95 transition"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Personal Info */}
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
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-400 px-1">Birth Date</span>
              <input
                type="date"
                value={draft.birthDate || '1998-06-15'}
                max={new Date().toISOString().slice(0, 10)}
                onChange={e => setDraft({ ...draft, birthDate: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-frost font-semibold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              />
            </label>
          </div>
        </div>

        {/* Body Metrics (string state prevents 019 / 02000 bug) */}
        <div className="space-y-1.5">
          <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Body Metrics
          </div>
          <div className="segment-card p-4 grid grid-cols-3 gap-2.5 text-xs tabular-nums">
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-400 px-1">Height (cm)</span>
              <input
                type="text"
                inputMode="decimal"
                value={numForm.heightCm}
                onChange={e => setNumForm({ ...numForm, heightCm: e.target.value })}
                className="w-full px-3 py-2.5 rounded-2xl bg-frost font-extrabold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-400 px-1">Weight (kg)</span>
              <input
                type="text"
                inputMode="decimal"
                value={numForm.weightKg}
                onChange={e => setNumForm({ ...numForm, weightKg: e.target.value })}
                className="w-full px-3 py-2.5 rounded-2xl bg-frost font-extrabold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-cobalt/80 px-1">Goal (kg)</span>
              <input
                type="text"
                inputMode="decimal"
                value={numForm.targetWeightKg}
                onChange={e => setNumForm({ ...numForm, targetWeightKg: e.target.value })}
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
              className="liquid-glass-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold active:scale-95 transition"
            >
              <Sparkles className="w-3 h-3" />
              <span>Auto-calculate</span>
            </button>
          </div>
          <div className="segment-card p-4 grid grid-cols-2 gap-2.5 text-xs tabular-nums">
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-orange-600 px-1">Calories (kcal)</span>
              <input
                type="text"
                inputMode="numeric"
                value={numForm.targetKcal}
                onChange={e => setNumForm({ ...numForm, targetKcal: e.target.value })}
                className="w-full px-3 py-2.5 rounded-2xl bg-orange-50 font-extrabold text-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-300"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-emerald-600 px-1">Protein (g)</span>
              <input
                type="text"
                inputMode="numeric"
                value={numForm.targetProtein}
                onChange={e => setNumForm({ ...numForm, targetProtein: e.target.value })}
                className="w-full px-3 py-2.5 rounded-2xl bg-emerald-50 font-extrabold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-300"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-yellow-600 px-1">Carbs (g)</span>
              <input
                type="text"
                inputMode="numeric"
                value={numForm.targetCarbs}
                onChange={e => setNumForm({ ...numForm, targetCarbs: e.target.value })}
                className="w-full px-3 py-2.5 rounded-2xl bg-yellow-50 font-extrabold text-yellow-700 focus:outline-none focus:ring-2 focus:ring-yellow-300"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-orange-600 px-1">Fat (g)</span>
              <input
                type="text"
                inputMode="numeric"
                value={numForm.targetFat}
                onChange={e => setNumForm({ ...numForm, targetFat: e.target.value })}
                className="w-full px-3 py-2.5 rounded-2xl bg-orange-50 font-extrabold text-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-300"
              />
            </label>
          </div>
        </div>

        {/* Password Section inside Personal Details */}
        <div className="space-y-1.5">
          <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Password
          </div>
          <div className="segment-card overflow-hidden">
            {!showPwForm ? (
              <button
                type="button"
                onClick={() => setShowPwForm(true)}
                className="w-full px-4 py-3.5 flex items-center gap-3 active:bg-frost transition text-left"
              >
                <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <span className="flex-1 text-xs font-extrabold text-obsidian">
                  {hasPassword ? 'Change Password' : 'Set Password'}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
              </button>
            ) : (
              <form onSubmit={handleChangePassword} className="p-4 space-y-2.5">
                {hasPassword && (
                  <div className="relative">
                    <input
                      type={showCurrentPw ? 'text' : 'password'}
                      required
                      value={currentPassword}
                      onChange={e => setCurrentPassword(e.target.value)}
                      placeholder="Current password"
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-2xl bg-frost text-xs font-medium text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPw(v => !v)}
                      aria-label="Toggle current password visibility"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 active:opacity-70 transition-opacity"
                    >
                      {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                )}

                <div className="relative">
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="New password (8+ chars, letter & number)"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-2xl bg-frost text-xs font-medium text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw(v => !v)}
                    aria-label="Toggle new password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 active:opacity-70 transition-opacity"
                  >
                    {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {pwError && (
                  <div className="px-3 py-2 rounded-xl bg-rose-50 text-rose-600 text-[11px] font-semibold">
                    {pwError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={discardPasswordForm}
                    className="py-2.5 rounded-full bg-frost text-obsidian text-xs font-bold active:scale-95 transition"
                  >
                    Discard
                  </button>
                  <button
                    type="submit"
                    disabled={pwSaving}
                    className="py-2.5 rounded-full bg-cobalt text-white text-xs font-bold active:scale-95 transition disabled:opacity-60"
                  >
                    {pwSaving ? 'Updating...' : 'Save'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        <button
          disabled={saving}
          onClick={saveProfile}
          className="w-full py-3.5 rounded-full bg-cobalt text-white text-sm font-bold active:scale-95 transition disabled:opacity-60 shadow-sm"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>

        {/* Minimal Circular Photo Crop & Position Modal */}
        {cropSrc && (
          <div className="fixed inset-0 z-[60] w-full h-[100dvh] bg-black/75 backdrop-blur-md flex items-center justify-center p-5">
            <div className="ios-fade-up w-full max-w-[330px] rounded-[30px] bg-[#141824] border border-white/10 p-5 space-y-4 text-center shadow-2xl">
              <div className="space-y-0.5">
                <h3 className="text-sm font-extrabold text-white">Adjust Photo</h3>
                <p className="text-[11px] text-white/55">Drag to position & zoom to crop</p>
              </div>

              <div
                onPointerDown={e => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragRef.current = {
                    x: e.clientX,
                    y: e.clientY,
                    ox: cropOffset.x,
                    oy: cropOffset.y
                  };
                }}
                onPointerMove={e => {
                  if (!dragRef.current) return;
                  const dx = e.clientX - dragRef.current.x;
                  const dy = e.clientY - dragRef.current.y;
                  setCropOffset({
                    x: Math.max(-160, Math.min(160, dragRef.current.ox + dx)),
                    y: Math.max(-160, Math.min(160, dragRef.current.oy + dy))
                  });
                }}
                onPointerUp={() => {
                  dragRef.current = null;
                }}
                className="relative w-[220px] h-[220px] mx-auto rounded-full overflow-hidden border-2 border-white/80 bg-black touch-none cursor-grab active:cursor-grabbing select-none"
              >
                <img
                  src={cropSrc}
                  alt="Crop preview"
                  draggable={false}
                  style={{
                    transform: `translate(${cropOffset.x}px, ${cropOffset.y}px) scale(${cropZoom})`,
                    transformOrigin: 'center'
                  }}
                  className="w-full h-full object-cover pointer-events-none"
                />
              </div>

              <div className="flex items-center gap-3 px-1">
                <span className="text-[10px] font-bold text-white/60">1x</span>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={cropZoom}
                  onChange={e => setCropZoom(Number(e.target.value))}
                  className="flex-1 accent-cobalt"
                />
                <span className="text-[10px] font-bold text-white/60">3x</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={savingCrop}
                  onClick={() => setCropSrc(null)}
                  className="py-2.5 rounded-full bg-white/10 text-white text-xs font-bold active:scale-95 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingCrop}
                  onClick={handleSaveCroppedAvatar}
                  className="py-2.5 rounded-full bg-cobalt text-white text-xs font-bold active:scale-95 transition disabled:opacity-60"
                >
                  {savingCrop ? 'Saving...' : 'Use Photo'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-4 pb-6 space-y-3.5 bg-frost min-h-full relative">
      {/* Top Header */}
      <div className="flex items-center justify-between pt-0.5">
        <h2 className="text-[24px] font-extrabold tracking-tight text-obsidian leading-none">
          Profile
        </h2>
        <button
          onClick={openEdit}
          className="liquid-glass-btn px-3.5 py-1.5 rounded-full text-xs font-bold active:scale-95 transition"
        >
          Edit
        </button>
      </div>

      {/* Compact Profile Summary Card */}
      <div className="ios-fade-up segment-card p-4 space-y-3">
        <div className="flex items-center gap-3">
          <Avatar size="w-12 h-12 text-base" />
          <div className="min-w-0 flex-1">
            <h3 className="text-[17px] font-extrabold text-obsidian leading-tight truncate">
              {draft.name}
            </h3>
            <p className="text-[11px] text-slate-400 font-medium truncate mt-0.5">
              {draft.email || draft.handle}
            </p>
          </div>
        </div>

        <button
          onClick={openEdit}
          className="w-full grid grid-cols-4 gap-1.5 pt-2.5 border-t border-slate-100 text-center tabular-nums active:opacity-80 transition"
        >
          <div className="py-1.5 px-1 rounded-xl bg-frost">
            <div className="text-[9.5px] font-semibold text-slate-400">Age</div>
            <div className="text-xs font-extrabold text-obsidian mt-0.5">{draft.age}</div>
          </div>
          <div className="py-1.5 px-1 rounded-xl bg-frost">
            <div className="text-[9.5px] font-semibold text-slate-400">Height</div>
            <div className="text-xs font-extrabold text-obsidian mt-0.5">
              {displayHeight(draft.heightCm)}
            </div>
          </div>
          <div className="py-1.5 px-1 rounded-xl bg-frost">
            <div className="text-[9.5px] font-semibold text-slate-400">Weight</div>
            <div className="text-xs font-extrabold text-obsidian mt-0.5">
              {displayWeight(draft.weightKg)}
            </div>
          </div>
          <div className="py-1.5 px-1 rounded-xl bg-cobalt-soft/70">
            <div className="text-[9.5px] font-semibold text-cobalt/80">Goal</div>
            <div className="text-xs font-extrabold text-cobalt mt-0.5">
              {displayWeight(draft.targetWeightKg)}
            </div>
          </div>
        </button>
      </div>

      {/* Daily Goals Card */}
      <div className="ios-fade-up segment-card p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[14px] font-extrabold text-obsidian">Daily Goals</span>
          <button
            onClick={openEdit}
            className="liquid-glass-btn text-[11px] font-bold px-3 py-1 rounded-full active:scale-95 transition"
          >
            Edit
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
          <div className="p-2.5 rounded-2xl bg-orange-50/90 flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-white/80 text-orange-500 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-fire text-base" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-orange-600/80">Calories</div>
              <div className="text-[13px] font-extrabold text-orange-700 leading-tight">
                {draft.targetKcal.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-emerald-50/90 flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-white/80 text-emerald-500 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-barbell text-base" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-emerald-600/80">Protein · {pPct}%</div>
              <div className="text-[13px] font-extrabold text-emerald-700 leading-tight">
                {draft.targetProtein}g
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-yellow-50/90 flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-white/80 text-yellow-500 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-grains text-base" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-yellow-600/80">Carbs · {cPct}%</div>
              <div className="text-[13px] font-extrabold text-yellow-700 leading-tight">
                {draft.targetCarbs}g
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-orange-50/70 flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-white/80 text-orange-500 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-avocado text-base" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-orange-600/80">Fat · {fPct}%</div>
              <div className="text-[13px] font-extrabold text-orange-700 leading-tight">
                {draft.targetFat}g
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Grouped Settings */}
      <div className="space-y-1.5">
        <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Settings
        </div>
        <div className="ios-fade-up segment-card overflow-hidden divide-y divide-slate-100">
          <button
            onClick={openEdit}
            className="w-full px-4 py-3 flex items-center gap-3 active:bg-frost transition text-left"
          >
            <div className="w-8 h-8 rounded-xl bg-cobalt-soft text-cobalt flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-user-circle text-lg" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-bold text-obsidian leading-tight">
                Personal Details
              </div>
              <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                Photo, body stats & password
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
          </button>

          <div className="px-4 py-3 flex items-center gap-3">
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${darkMode ? 'bg-indigo-500/20 text-indigo-400' : 'bg-slate-100 text-slate-700'}`}>
              {darkMode ? <Moon className="w-4 h-4 stroke-[2.2]" /> : <Sun className="w-4 h-4 stroke-[2.2]" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-bold text-obsidian leading-tight">
                Dark Mode
              </div>
              <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                {darkMode ? 'Dark appearance active' : 'Light appearance active'}
              </div>
            </div>
            <button
              role="switch"
              aria-label="Toggle Dark Mode"
              aria-checked={darkMode}
              onClick={toggleDarkMode}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                darkMode ? 'bg-cobalt' : 'bg-slate-200'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                  darkMode ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="px-4 py-3 flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-yellow-50 text-yellow-600 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-ruler text-lg" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-bold text-obsidian leading-tight">Units</div>
              <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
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

          <button
            type="button"
            onClick={openNotifications}
            className="w-full px-4 py-3 flex items-center gap-3 active:bg-frost transition text-left"
          >
            <div className="w-8 h-8 rounded-xl bg-cobalt-soft text-cobalt flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-bold text-obsidian leading-tight">
                Notifications
              </div>
              <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                {notifPrefs.mealRemindersEnabled
                  ? `${notifPrefs.reminders.length} daily meal reminder${notifPrefs.reminders.length === 1 ? '' : 's'}`
                  : 'Reminders paused'}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
          </button>

          <button
            type="button"
            onClick={openSupport}
            className="w-full px-4 py-3 flex items-center gap-3 active:bg-frost transition text-left"
          >
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <LifeBuoy className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-bold text-obsidian leading-tight">
                Help &amp; Support
              </div>
              <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                Report a bug or send feedback
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
          </button>
        </div>
      </div>

      {/* Compact Sign Out & Delete Buttons */}
      <div className="grid grid-cols-2 gap-2 pt-0.5">
        <button
          onClick={() => setConfirmModal('logout')}
          className="py-2.5 px-3 rounded-2xl bg-white border border-slate-200/80 text-obsidian text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
        <button
          onClick={() => setConfirmModal('delete')}
          className="py-2.5 px-3 rounded-2xl bg-rose-50 border border-rose-200/70 text-rose-600 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete Account</span>
        </button>
      </div>

      {/* Subtle footer version */}
      <div className="text-center text-[10px] font-semibold text-slate-300 tabular-nums pt-0.5">
        Nutricio v{APP_VERSION}
      </div>

      {/* Confirmation Modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 w-full h-[100dvh] bg-obsidian/45 backdrop-blur-sm flex items-center justify-center p-5">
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
                  : 'Are you sure you want to sign out of Nutricio on this device?'}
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
