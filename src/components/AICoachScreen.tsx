import { ChevronLeft, Flame, Send, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { kryoApi } from '../api/client';
import type { CoachMessage, ScreenId } from '../types';

interface AICoachScreenProps {
  remaining: { kcal: number; protein: number };
  date: string;
  onNavigate: (screen: ScreenId) => void;
}

const QUICK_TOPICS = [
  'High-protein dinner ideas',
  'Pre-workout carb tips',
  'How to hit fiber goal?'
];

const AI_MODES = ['Default', 'Goggins'] as const;
const AI_CACHE_KEY = 'kryo_ai_settings_v1';

interface CachedAiSettings {
  name: string;
  style: string;
  memory: string;
  learnFromChats: boolean;
  gogginsTheme: boolean;
}

function readCachedAiSettings(): CachedAiSettings | null {
  try {
    const raw = localStorage.getItem(AI_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAiSettings>;
    return {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : 'AI Coach',
      style: parsed.style === 'Goggins' ? 'Goggins' : 'Default',
      memory: typeof parsed.memory === 'string' ? parsed.memory : '',
      learnFromChats: typeof parsed.learnFromChats === 'boolean' ? parsed.learnFromChats : true,
      gogginsTheme: typeof parsed.gogginsTheme === 'boolean' ? parsed.gogginsTheme : true
    };
  } catch {
    return null;
  }
}

function writeCachedAiSettings(s: CachedAiSettings) {
  try {
    localStorage.setItem(AI_CACHE_KEY, JSON.stringify(s));
  } catch {
    // Ignore storage errors
  }
}

export function AICoachScreen({ date, onNavigate }: AICoachScreenProps) {
  const cached = readCachedAiSettings();
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const [aiName, setAiName] = useState(cached?.name || 'AI Coach');
  const [aiStyle, setAiStyle] = useState<string>(cached?.style || 'Default');
  const [aiMemory, setAiMemory] = useState(cached?.memory || '');
  const [learnFromChats, setLearnFromChats] = useState(cached?.learnFromChats ?? true);
  const [gogginsTheme, setGogginsTheme] = useState(cached?.gogginsTheme ?? true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [newChipText, setNewChipText] = useState('');

  const scrollRef = useRef<HTMLDivElement>(null);

  const isAggressive = aiStyle === 'Goggins' && gogginsTheme;

  useEffect(() => {
    kryoApi
      .getCoachChat()
      .then(res => setMessages(res.messages))
      .catch(() => setError('Could not load chat history'));

    kryoApi
      .getAiSettings()
      .then(s => {
        const next: CachedAiSettings = {
          name: s.name || 'AI Coach',
          style: s.style === 'Goggins' ? 'Goggins' : 'Default',
          memory: s.memory || '',
          learnFromChats: s.learnFromChats,
          gogginsTheme: s.gogginsTheme ?? true
        };
        setAiName(next.name);
        setAiStyle(next.style);
        setAiMemory(next.memory);
        setLearnFromChats(next.learnFromChats);
        setGogginsTheme(next.gogginsTheme);
        writeCachedAiSettings(next);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (scrollRef.current && !showSettings) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, showSettings]);

  async function sendPrompt(preset?: string) {
    const text = (preset ?? input).trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    if (!preset) setInput('');

    // Optimistically show the user's message immediately before the AI responds
    const tempId = `temp_u_${Date.now()}`;
    const optimisticMsg: CoachMessage = {
      id: tempId,
      role: 'user',
      text,
      created_at: new Date().toISOString()
    };
    setMessages(prev => [...prev, optimisticMsg]);

    try {
      const res = await kryoApi.sendCoachMessage(text, date);
      setMessages(res.messages);
      if (typeof res.memory === 'string') setAiMemory(res.memory);
    } catch (err) {
      setMessages(prev => prev.filter(m => m.id !== tempId));
      setError(err instanceof Error ? err.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  }

  async function handleSaveSettings() {
    setSavingSettings(true);
    setSettingsSaved(false);
    try {
      const updated = await kryoApi.updateAiSettings({
        name: aiName.trim() || 'AI Coach',
        style: aiStyle,
        memory: aiMemory,
        learnFromChats,
        gogginsTheme
      });
      setAiName(updated.name);
      setAiStyle(updated.style);
      setAiMemory(updated.memory);
      setLearnFromChats(updated.learnFromChats);
      setGogginsTheme(updated.gogginsTheme);
      writeCachedAiSettings({
        name: updated.name,
        style: updated.style,
        memory: updated.memory,
        learnFromChats: updated.learnFromChats,
        gogginsTheme: updated.gogginsTheme
      });
      setSettingsSaved(true);
      setTimeout(() => {
        setSettingsSaved(false);
        setShowSettings(false);
      }, 650);
    } catch {
      setError('Could not save AI settings');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleClearChat() {
    try {
      await kryoApi.clearCoachChat();
      setMessages([]);
      setShowSettings(false);
    } catch {
      setError('Could not clear chat');
    }
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center px-3.5 py-3 w-full h-[100dvh] backdrop-blur-md transition-colors duration-300 ${
        isAggressive ? 'bg-black/55' : 'bg-obsidian/25'
      }`}
      onClick={() => onNavigate('dashboard')}
    >
      {/* Floating iOS Liquid Glass Chat Bubble */}
      <div
        onClick={e => e.stopPropagation()}
        className={`ai-scale-from-btn w-full max-w-[404px] h-[86dvh] max-h-[760px] rounded-[34px] backdrop-blur-2xl flex flex-col overflow-hidden transition-all duration-300 ${
          isAggressive
            ? 'bg-[#0e1015]/95 border border-rose-500/35 shadow-[0_28px_70px_-14px_rgba(225,29,72,0.45),inset_0_1px_0_rgba(255,255,255,0.08)]'
            : 'bg-white/85 border border-white/80 shadow-[0_28px_70px_-18px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,0.9)]'
        }`}
      >
        {/* Minimal Frosted Header */}
        <div
          className={`px-4 py-3.5 border-b flex items-center justify-between shrink-0 transition-colors duration-300 ${
            isAggressive ? 'border-white/10 bg-black/25' : 'border-slate-900/5 bg-white/35'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {showSettings ? (
              <button
                onClick={() => setShowSettings(false)}
                aria-label="Back to chat"
                className={`w-9 h-9 rounded-full flex items-center justify-center active:scale-95 transition shrink-0 ${
                  isAggressive ? 'bg-white/10 text-white' : 'bg-slate-900/5 text-obsidian'
                }`}
              >
                <ChevronLeft className="w-4 h-4 stroke-[2.4]" />
              </button>
            ) : (
              <div
                className={`w-9 h-9 rounded-2xl text-white flex items-center justify-center shadow-sm shrink-0 transition-all duration-300 ${
                  isAggressive
                    ? 'bg-gradient-to-br from-rose-600 to-orange-500'
                    : 'bg-gradient-to-br from-cobalt to-cyan-400'
                }`}
              >
                {isAggressive ? <Flame className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
              </div>
            )}
            <div className="flex items-center gap-1.5 min-w-0">
              <h2
                className={`text-[19px] font-extrabold leading-tight truncate ${
                  isAggressive ? 'text-white' : 'text-obsidian'
                }`}
              >
                {showSettings ? 'Customize' : aiName}
              </h2>
              {!showSettings && (
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isAggressive ? 'bg-rose-500 animate-pulse' : 'bg-emerald-400'
                  }`}
                />
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!showSettings && (
              <button
                onClick={() => setShowSettings(true)}
                aria-label="Customize AI"
                title="Customize AI"
                className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-95 transition ${
                  isAggressive ? 'bg-white/10 text-white/80' : 'bg-slate-900/5 text-slate-500'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => onNavigate('dashboard')}
              aria-label="Close AI Coach"
              className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-95 transition ${
                isAggressive ? 'bg-white/10 text-white/80' : 'bg-slate-900/5 text-slate-500'
              }`}
            >
              <X className="w-4 h-4 stroke-[2.4]" />
            </button>
          </div>
        </div>

        {/* Customize AI Settings View */}
        {showSettings ? (
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <label className="block space-y-1.5">
              <span
                className={`text-[11px] font-bold uppercase tracking-wider px-1 ${
                  isAggressive ? 'text-slate-400' : 'text-slate-400'
                }`}
              >
                Name
              </span>
              <input
                type="text"
                maxLength={40}
                value={aiName}
                onChange={e => setAiName(e.target.value)}
                placeholder="AI Coach"
                className={`w-full px-4 py-2.5 rounded-2xl text-sm font-bold focus:outline-none focus:ring-2 ${
                  isAggressive
                    ? 'bg-white/10 text-white placeholder-white/40 focus:ring-rose-500/40'
                    : 'bg-white/90 text-obsidian focus:ring-cobalt/30'
                }`}
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1 block">
                Mode
              </span>
              <div
                className={`grid grid-cols-2 gap-1 p-1 rounded-full ${
                  isAggressive ? 'bg-white/10' : 'bg-white/75'
                }`}
              >
                {AI_MODES.map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setAiStyle(mode)}
                    className={`py-2 rounded-full text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                      aiStyle === mode
                        ? mode === 'Goggins' && gogginsTheme
                          ? 'bg-gradient-to-r from-rose-600 to-orange-500 text-white shadow-xs'
                          : 'bg-cobalt text-white shadow-xs'
                        : isAggressive
                          ? 'text-white/60'
                          : 'text-slate-500'
                    }`}
                  >
                    {mode === 'Goggins' && <Flame className="w-3.5 h-3.5" />}
                    <span>{mode}</span>
                  </button>
                ))}
              </div>
            </div>

            {aiStyle === 'Goggins' && (
              <div
                className={`px-4 py-3 rounded-2xl flex items-center justify-between gap-3 transition-colors ${
                  isAggressive ? 'bg-rose-500/15 border border-rose-500/30' : 'bg-white/80'
                }`}
              >
                <div>
                  <div
                    className={`text-xs font-extrabold ${
                      isAggressive ? 'text-white' : 'text-obsidian'
                    }`}
                  >
                    Aggressive theme
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Dark crimson look for Goggins mode
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={gogginsTheme}
                  onClick={() => setGogginsTheme(v => !v)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                    gogginsTheme ? 'bg-rose-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                      gogginsTheme ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            )}

            <div
              className={`px-4 py-3 rounded-2xl flex items-center justify-between gap-3 ${
                isAggressive ? 'bg-white/10' : 'bg-white/80'
              }`}
            >
              <div>
                <div
                  className={`text-xs font-extrabold ${
                    isAggressive ? 'text-white' : 'text-obsidian'
                  }`}
                >
                  Learn from chats
                </div>
                <div className="text-[11px] text-slate-400">
                  Remembers your food preferences
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={learnFromChats}
                onClick={() => setLearnFromChats(v => !v)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                  learnFromChats ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                    learnFromChats ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Saved Memory
                </span>
                {aiMemory && (
                  <button
                    type="button"
                    onClick={() => setAiMemory('')}
                    className="text-[11px] font-bold text-rose-500"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {/* Removable preference chips */}
              {aiMemory.trim() && (
                <div className="flex flex-wrap gap-1.5">
                  {aiMemory
                    .split('·')
                    .map(s => s.trim())
                    .filter(Boolean)
                    .map((chip, idx, arr) => (
                      <span
                        key={`${chip}-${idx}`}
                        className={`inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded-full text-[11.5px] font-semibold ${
                          isAggressive
                            ? 'bg-white/15 text-white'
                            : 'bg-cobalt-soft text-cobalt'
                        }`}
                      >
                        <span>{chip}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${chip}`}
                          onClick={() => {
                            const next = arr.filter((_, i) => i !== idx).join(' · ');
                            setAiMemory(next);
                          }}
                          className="w-4 h-4 rounded-full bg-black/10 hover:bg-black/20 flex items-center justify-center text-[10px] leading-none"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                </div>
              )}

              {/* Add new preference chip */}
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newChipText}
                  onChange={e => setNewChipText(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const t = newChipText.trim();
                      if (!t) return;
                      setAiMemory(prev => (prev.trim() ? `${prev.trim()} · ${t}` : t).slice(-600));
                      setNewChipText('');
                    }
                  }}
                  placeholder="Add rule (e.g. be more friendly, no nuts)..."
                  className={`flex-1 px-3.5 py-2 rounded-full text-xs font-medium focus:outline-none focus:ring-2 ${
                    isAggressive
                      ? 'bg-white/10 text-white placeholder-white/35 focus:ring-rose-500/40'
                      : 'bg-white/90 text-obsidian placeholder-slate-400 focus:ring-cobalt/30'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => {
                    const t = newChipText.trim();
                    if (!t) return;
                    setAiMemory(prev => (prev.trim() ? `${prev.trim()} · ${t}` : t).slice(-600));
                    setNewChipText('');
                  }}
                  className={`px-3.5 py-2 rounded-full text-xs font-bold shrink-0 active:scale-95 transition ${
                    isAggressive ? 'bg-rose-600 text-white' : 'bg-cobalt text-white'
                  }`}
                >
                  Add
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={savingSettings}
              onClick={handleSaveSettings}
              className={`w-full py-3 rounded-full text-white text-xs font-extrabold active:scale-95 transition shadow-sm disabled:opacity-60 ${
                isAggressive
                  ? 'bg-gradient-to-r from-rose-600 to-orange-500'
                  : 'bg-gradient-to-br from-cobalt to-cyan-500'
              }`}
            >
              {settingsSaved ? 'Saved!' : savingSettings ? 'Saving...' : 'Save Settings'}
            </button>

            <div className={`pt-2 border-t ${isAggressive ? 'border-white/10' : 'border-slate-900/5'}`}>
              <button
                type="button"
                onClick={handleClearChat}
                className={`w-full py-2.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition ${
                  isAggressive ? 'bg-rose-500/15 text-rose-400' : 'bg-rose-50/90 text-rose-600'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Chat History</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Scrollable Messages */}
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto px-4 py-4 space-y-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {error && (
                <div className="px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-amber-800 bg-amber-50/90">
                  {error}
                </div>
              )}

              {messages.length === 0 && !error && (
                <div className="h-full flex flex-col items-center justify-center text-center gap-2.5 px-6">
                  <div
                    className={`w-12 h-12 rounded-3xl flex items-center justify-center ${
                      isAggressive
                        ? 'bg-rose-500/20 text-rose-400'
                        : 'bg-cobalt-soft/60 text-cobalt/80'
                    }`}
                  >
                    {isAggressive ? <Flame className="w-6 h-6" /> : <Sparkles className="w-6 h-6" />}
                  </div>
                  <p
                    className={`text-[15px] font-bold ${
                      isAggressive ? 'text-white/85' : 'text-obsidian/80'
                    }`}
                  >
                    {isAggressive ? 'Stay hard. What do you need?' : 'How can I help today?'}
                  </p>
                </div>
              )}

              {messages.map(msg =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="ios-fade-up flex justify-end">
                    <div
                      className={`max-w-[82%] px-4 py-2.5 rounded-[22px] rounded-br-md text-white text-[13px] font-medium leading-relaxed shadow-sm ${
                        isAggressive
                          ? 'bg-gradient-to-br from-rose-600 to-orange-500'
                          : 'bg-gradient-to-br from-cobalt to-cyan-500'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="ios-fade-up flex items-end gap-2">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isAggressive
                          ? 'bg-rose-500/20 text-rose-400'
                          : 'bg-cobalt-soft text-cobalt'
                      }`}
                    >
                      {isAggressive ? (
                        <Flame className="w-3.5 h-3.5" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div
                      className={`max-w-[82%] px-4 py-2.5 rounded-[22px] rounded-bl-md text-[13px] leading-relaxed shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] ${
                        isAggressive
                          ? 'bg-white/10 text-white'
                          : 'bg-white/95 text-obsidian'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                )
              )}

              {sending && (
                <div className="flex items-end gap-2">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                      isAggressive
                        ? 'bg-rose-500/20 text-rose-400'
                        : 'bg-cobalt-soft text-cobalt'
                    }`}
                  >
                    {isAggressive ? (
                      <Flame className="w-3.5 h-3.5 animate-pulse" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                    )}
                  </div>
                  <div
                    className={`px-4 py-2.5 rounded-[22px] rounded-bl-md text-xs font-semibold shadow-xs ${
                      isAggressive
                        ? 'bg-white/10 text-white/60'
                        : 'bg-white/95 text-slate-400'
                    }`}
                  >
                    Thinking...
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Transparent Chips & Composer */}
            <div className="p-3.5 pt-2 space-y-2.5 shrink-0 bg-transparent">
              <div className="flex gap-1.5 overflow-x-auto bg-transparent [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {QUICK_TOPICS.map(topic => (
                  <button
                    key={topic}
                    onClick={() => sendPrompt(topic)}
                    className={`px-3 py-1.5 rounded-full bg-transparent border text-[11px] font-semibold whitespace-nowrap active:scale-95 transition shrink-0 ${
                      isAggressive
                        ? 'border-white/20 text-white/80'
                        : 'border-slate-900/12 text-obsidian/85'
                    }`}
                  >
                    {topic}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && sendPrompt()}
                  placeholder={`Message ${aiName}...`}
                  className={`flex-1 px-4 py-3 rounded-full text-[13px] font-medium focus:outline-none focus:ring-2 ${
                    isAggressive
                      ? 'bg-white/10 text-white placeholder-white/40 focus:ring-rose-500/40'
                      : 'bg-white/95 text-obsidian placeholder-slate-400 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus:ring-cobalt/30'
                  }`}
                />
                <button
                  disabled={sending || !input.trim()}
                  onClick={() => sendPrompt()}
                  className={`w-11 h-11 rounded-full text-white flex items-center justify-center shrink-0 active:scale-90 transition shadow-sm disabled:opacity-45 ${
                    isAggressive
                      ? 'bg-gradient-to-br from-rose-600 to-orange-500'
                      : 'bg-gradient-to-br from-cobalt to-cyan-500'
                  }`}
                >
                  <Send className="w-4 h-4 stroke-[2.2]" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
