import { ChevronLeft, Send, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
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

  useEffect(() => {
    kryoApi
      .getCoachChat()
      .then(res => setMessages(res.messages))
      .catch(() => setError('Could not load chat history'));
  }, []);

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
    <div className="flex flex-col min-h-full bg-frost">
      {/* Vibrant Coach Header */}
      <div className="bg-gradient-to-br from-[#1E3A8A] via-[#2563EB] to-[#0EA5E9] text-white p-4 space-y-3 shrink-0 rounded-b-[28px] shadow-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => onNavigate('dashboard')}
              className="w-9 h-9 rounded-full bg-white/20 text-white flex items-center justify-center backdrop-blur-md active:scale-95 transition"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.4]" />
            </button>
            <div>
              <span className="text-[11px] font-semibold text-white/80">KRYO Intelligence</span>
              <h2 className="text-base font-extrabold leading-tight">AI Coach</h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-2.5 py-1 rounded-full bg-white/20 text-white text-[10px] font-bold">
              Online
            </span>
            <button
              onClick={handleClearChat}
              title="Clear chat"
              className="w-8 h-8 rounded-full bg-white/15 text-white/85 hover:text-white flex items-center justify-center"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="px-3.5 py-2 rounded-2xl bg-white/15 flex items-center justify-between text-xs tabular-nums">
          <span className="text-white/80">Remaining today</span>
          <span className="text-white font-bold">
            {remaining.kcal.toLocaleString()} kcal · {remaining.protein}g protein
          </span>
        </div>
      </div>

      {/* Chat Messages */}
      <div className="flex-1 p-4 space-y-3 overflow-y-auto phone-scroll">
        {error && (
          <div className="segment-card p-3 text-xs font-semibold text-amber-800 bg-amber-50">
            {error}
          </div>
        )}
        {messages.length === 0 && !error && (
          <div className="segment-card p-6 text-center space-y-2">
            <div className="w-11 h-11 mx-auto rounded-2xl bg-blue-50 text-cobalt flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-obsidian">No messages yet</p>
            <p className="text-xs text-slate-400">
              Ask about meals, macros, or tips for your remaining{' '}
              {remaining.kcal.toLocaleString()} kcal.
            </p>
          </div>
        )}
        {messages.map(msg =>
          msg.role === 'user' ? (
            <div key={msg.id} className="ios-fade-up flex justify-end">
              <div className="max-w-[82%] px-4 py-2.5 rounded-3xl rounded-br-md bg-cobalt text-white text-[13px] font-medium leading-relaxed shadow-xs">
                {msg.text}
              </div>
            </div>
          ) : (
            <div key={msg.id} className="ios-fade-up flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-2xl bg-violet-100 text-violet-600 flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="max-w-[84%] segment-card px-4 py-2.5 rounded-3xl rounded-bl-md text-[13px] text-obsidian leading-relaxed">
                {msg.text}
              </div>
            </div>
          )
        )}
      </div>

      {/* Quick Chips & Composer */}
      <div className="p-3 bg-transparent space-y-2.5 shrink-0">
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 phone-scroll">
          {QUICK_TOPICS.map(topic => (
            <button
              key={topic}
              onClick={() => sendPrompt(topic)}
              className="px-3 py-1.5 rounded-full bg-white shadow-xs text-[11px] font-semibold text-obsidian whitespace-nowrap active:scale-95 transition"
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
            placeholder="Ask about meals or macros..."
            className="flex-1 px-4 py-3 rounded-full bg-white shadow-xs text-[13px] font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/25"
          />
          <button
            disabled={sending}
            onClick={() => sendPrompt()}
            className="w-11 h-11 rounded-full bg-cobalt text-white flex items-center justify-center shrink-0 hover:bg-cobalt-deep active:scale-90 transition shadow-sm"
          >
            <Send className="w-4 h-4 stroke-[2.2]" />
          </button>
        </div>
      </div>
    </div>
  );
}
