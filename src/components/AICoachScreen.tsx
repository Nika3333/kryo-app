import { Send, Sparkles, Trash2, X } from 'lucide-react';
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

export function AICoachScreen({ remaining, date, onNavigate }: AICoachScreenProps) {
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    kryoApi
      .getCoachChat()
      .then(res => setMessages(res.messages))
      .catch(() => setError('Could not load chat history'));
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  async function sendPrompt(preset?: string) {
    const text = (preset ?? input).trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    if (!preset) setInput('');

    try {
      const res = await kryoApi.sendCoachMessage(text, date);
      setMessages(res.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  }

  async function handleClearChat() {
    try {
      await kryoApi.clearCoachChat();
      setMessages([]);
    } catch {
      setError('Could not clear chat');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-3.5 py-3 bg-obsidian/25 backdrop-blur-md"
      onClick={() => onNavigate('dashboard')}
    >
      {/* Floating iOS Liquid Glass Speech Bubble */}
      <div
        onClick={e => e.stopPropagation()}
        className="relative ios-fade-up w-full max-w-[404px] h-[86dvh] max-h-[760px]"
      >
        {/* Subtle pointy talk-bubble tail (top-right) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 22 18"
          className="w-5 h-4 absolute -top-2.5 right-6 text-white/85 drop-shadow-sm pointer-events-none"
          fill="currentColor"
        >
          <path d="M2 18 L15 2 C16.5 0.3 19.2 1.1 19.5 3.3 L21 18 Z" />
        </svg>

        <div className="w-full h-full rounded-[34px] rounded-tr-[12px] bg-white/85 backdrop-blur-2xl border border-white/80 shadow-[0_28px_70px_-18px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,0.9)] flex flex-col overflow-hidden">
        {/* Minimal Frosted Header */}
        <div className="px-4 py-3.5 border-b border-slate-900/5 flex items-center justify-between shrink-0 bg-white/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-cobalt to-cyan-400 text-white flex items-center justify-center shadow-sm shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15px] font-extrabold text-obsidian leading-tight">
                  AI Coach
                </h2>
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              </div>
              <p className="text-[11px] font-semibold text-slate-400 tabular-nums truncate">
                {remaining.kcal.toLocaleString()} kcal · {remaining.protein}g protein left
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                onClick={handleClearChat}
                title="Clear chat"
                className="w-8 h-8 rounded-full bg-slate-900/5 text-slate-400 hover:text-rose-500 flex items-center justify-center active:scale-95 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => onNavigate('dashboard')}
              aria-label="Close AI Coach"
              className="w-8 h-8 rounded-full bg-slate-900/5 text-slate-500 flex items-center justify-center active:scale-95 transition"
            >
              <X className="w-4 h-4 stroke-[2.4]" />
            </button>
          </div>
        </div>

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
            <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2.5">
              <div className="w-14 h-14 rounded-3xl bg-cobalt-soft/80 text-cobalt flex items-center justify-center shadow-xs">
                <Sparkles className="w-7 h-7" />
              </div>
              <p className="text-[15px] font-extrabold text-obsidian">Ask anything about meals</p>
              <p className="text-xs text-slate-400 leading-relaxed max-w-[240px]">
                Get quick ideas, macro swaps, or tips tailored to your remaining{' '}
                <strong className="text-slate-600">{remaining.kcal.toLocaleString()} kcal</strong>.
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

        {/* Bottom Chips & Composer */}
        <div className="p-3.5 pt-2.5 space-y-2.5 shrink-0 bg-white/50 border-t border-slate-900/5">
          <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {QUICK_TOPICS.map(topic => (
              <button
                key={topic}
                onClick={() => sendPrompt(topic)}
                className="px-3 py-1.5 rounded-full bg-white/90 shadow-[0_2px_8px_-3px_rgba(15,23,42,0.1)] text-[11px] font-semibold text-obsidian whitespace-nowrap active:scale-95 transition shrink-0"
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
              placeholder="Message AI Coach..."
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
        </div>
      </div>
    </div>
  );
}
