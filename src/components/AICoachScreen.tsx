import { ChevronLeft, Send, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react';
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

const AI_STYLES = ['Chill', 'Goggins', 'Hype'] as const;

export function AICoachScreen({ date, onNavigate }: AICoachScreenProps) {
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const [aiName, setAiName] = useState('AI Coach');
  const [aiStyle, setAiStyle] = useState<string>('Chill');
  const [aiMemory, setAiMemory] = useState('');
  const [learnFromChats, setLearnFromChats] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    kryoApi
      .getCoachChat()
      .then(res => setMessages(res.messages))
      .catch(() => setError('Could not load chat history'));

    kryoApi
      .getAiSettings()
      .then(s => {
        setAiName(s.name || 'AI Coach');
        setAiStyle(AI_STYLES.includes(s.style as (typeof AI_STYLES)[number]) ? s.style : 'Chill');
        setAiMemory(s.memory || '');
        setLearnFromChats(s.learnFromChats);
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

    try {
      const res = await kryoApi.sendCoachMessage(text, date);
      setMessages(res.messages);
      if (typeof res.memory === 'string') setAiMemory(res.memory);
    } catch (err) {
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
        learnFromChats
      });
      setAiName(updated.name);
      setAiStyle(updated.style);
      setAiMemory(updated.memory);
      setLearnFromChats(updated.learnFromChats);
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
      className="fixed inset-0 z-50 flex items-center justify-center px-3.5 py-3 bg-obsidian/25 backdrop-blur-md"
      onClick={() => onNavigate('dashboard')}
    >
      {/* Floating iOS Liquid Glass Chat Bubble */}
      <div
        onClick={e => e.stopPropagation()}
        className="ios-fade-up w-full max-w-[404px] h-[86dvh] max-h-[760px] rounded-[34px] bg-white/85 backdrop-blur-2xl border border-white/80 shadow-[0_28px_70px_-18px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,0.9)] flex flex-col overflow-hidden"
      >
        {/* Minimal Frosted Header */}
        <div className="px-4 py-3.5 border-b border-slate-900/5 flex items-center justify-between shrink-0 bg-white/35">
          <div className="flex items-center gap-2.5 min-w-0">
            {showSettings ? (
              <button
                onClick={() => setShowSettings(false)}
                aria-label="Back to chat"
                className="w-9 h-9 rounded-full bg-slate-900/5 text-obsidian flex items-center justify-center active:scale-95 transition shrink-0"
              >
                <ChevronLeft className="w-4 h-4 stroke-[2.4]" />
              </button>
            ) : (
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-cobalt to-cyan-400 text-white flex items-center justify-center shadow-sm shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
            )}
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="text-[19px] font-extrabold text-obsidian leading-tight truncate">
                {showSettings ? 'Customize' : aiName}
              </h2>
              {!showSettings && <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!showSettings && (
              <button
                onClick={() => setShowSettings(true)}
                aria-label="Customize AI"
                title="Customize AI"
                className="w-8 h-8 rounded-full bg-slate-900/5 text-slate-500 flex items-center justify-center active:scale-95 transition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => onNavigate('dashboard')}
              aria-label="Close AI Helper"
              className="w-8 h-8 rounded-full bg-slate-900/5 text-slate-500 flex items-center justify-center active:scale-95 transition"
            >
              <X className="w-4 h-4 stroke-[2.4]" />
            </button>
          </div>
        </div>

        {/* Customize AI Settings View */}
        {showSettings ? (
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <label className="block space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                Name
              </span>
              <input
                type="text"
                maxLength={40}
                value={aiName}
                onChange={e => setAiName(e.target.value)}
                placeholder="AI Coach"
                className="w-full px-4 py-2.5 rounded-2xl bg-white/90 text-sm font-bold text-obsidian focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1 block">
                Mood
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-white/75">
                {AI_STYLES.map(style => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setAiStyle(style)}
                    className={`py-2 rounded-full text-xs font-bold transition ${
                      aiStyle === style
                        ? 'bg-cobalt text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            <div className="px-4 py-3 rounded-2xl bg-white/80 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-obsidian">Learn from chats</div>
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
                  learnFromChats ? 'bg-emerald-500' : 'bg-slate-200'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                    learnFromChats ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <label className="block space-y-1.5">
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
                    Clear
                  </button>
                )}
              </div>
              <textarea
                rows={3}
                maxLength={600}
                value={aiMemory}
                onChange={e => setAiMemory(e.target.value)}
                placeholder="Preferences learned from your chats appear here..."
                className="w-full px-4 py-2.5 rounded-2xl bg-white/90 text-xs font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30 resize-none"
              />
            </label>

            <button
              type="button"
              disabled={savingSettings}
              onClick={handleSaveSettings}
              className="w-full py-3 rounded-full bg-gradient-to-br from-cobalt to-cyan-500 text-white text-xs font-extrabold active:scale-95 transition shadow-sm disabled:opacity-60"
            >
              {settingsSaved ? 'Saved!' : savingSettings ? 'Saving...' : 'Save Settings'}
            </button>

            <div className="pt-2 border-t border-slate-900/5">
              <button
                type="button"
                onClick={handleClearChat}
                className="w-full py-2.5 rounded-full bg-rose-50/90 text-rose-600 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition"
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
                  <div className="w-12 h-12 rounded-3xl bg-cobalt-soft/60 text-cobalt/80 flex items-center justify-center">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <p className="text-[15px] font-bold text-obsidian/80">
                    How can I help today?
                  </p>
                </div>
              )}

              {messages.map(msg =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="ios-fade-up flex justify-end">
                    <div className="max-w-[82%] px-4 py-2.5 rounded-[22px] rounded-br-md bg-gradient-to-br from-cobalt to-cyan-500 text-white text-[13px] font-medium leading-relaxed shadow-sm">
                      {msg.text}
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="ios-fade-up flex items-end gap-2">
                    <div className="w-7 h-7 rounded-full bg-cobalt-soft text-cobalt flex items-center justify-center shrink-0">
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                    <div className="max-w-[82%] px-4 py-2.5 rounded-[22px] rounded-bl-md bg-white/95 text-[13px] text-obsidian leading-relaxed shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)]">
                      {msg.text}
                    </div>
                  </div>
                )
              )}

              {sending && (
                <div className="flex items-end gap-2">
                  <div className="w-7 h-7 rounded-full bg-cobalt-soft text-cobalt flex items-center justify-center shrink-0">
                    <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                  </div>
                  <div className="px-4 py-2.5 rounded-[22px] rounded-bl-md bg-white/95 text-xs font-semibold text-slate-400 shadow-xs">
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
                    className="px-3 py-1.5 rounded-full bg-transparent border border-slate-900/12 text-[11px] font-semibold text-obsidian/85 whitespace-nowrap active:scale-95 transition shrink-0"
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
                  className="flex-1 px-4 py-3 rounded-full bg-white/95 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] text-[13px] font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                />
                <button
                  disabled={sending || !input.trim()}
                  onClick={() => sendPrompt()}
                  className="w-11 h-11 rounded-full bg-gradient-to-br from-cobalt to-cyan-500 text-white flex items-center justify-center shrink-0 active:scale-90 transition shadow-sm disabled:opacity-45"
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
