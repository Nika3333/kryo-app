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
      {/* ZONE A: DARK OBSIDIAN COACH HEADER WITH LIVE MACRO CONTEXT */}
      <div className="bg-obsidian text-white p-4 space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => onNavigate('dashboard')}
              className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.4]" />
            </button>
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cobalt-ice">
                KRYO Intelligence
              </span>
              <h2 className="text-base font-extrabold leading-tight">Ask AI Nutrition Coach</h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-2.5 py-1 rounded-full bg-cobalt/25 border border-cobalt-ice/30 text-cobalt-ice font-mono text-[10px] font-bold">
              ONLINE
            </span>
            <button
              onClick={handleClearChat}
              title="Clear chat"
              className="w-7 h-7 rounded-full bg-white/10 text-slate-300 hover:text-white flex items-center justify-center"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-white/[0.07] border border-white/10 flex items-center justify-between text-[11px] font-mono">
          <span className="text-slate-300">Live Context:</span>
          <span className="text-white font-bold">
            {remaining.kcal.toLocaleString()} kcal ·{' '}
            <span className="text-cobalt-ice">{remaining.protein}g Protein left</span>
          </span>
        </div>
      </div>

      {/* ZONE B: CONVERSATIONAL MESSAGE STREAM */}
      <div className="flex-1 p-4 space-y-3 overflow-y-auto phone-scroll">
        {error && (
          <div className="segment-card p-2.5 text-xs font-semibold text-obsidian bg-cobalt-soft border-cobalt/30">
            {error}
          </div>
        )}
        {messages.length === 0 && !error && (
          <div className="segment-card p-4 text-center text-xs text-slate-500">
            Ask anything about your remaining {remaining.kcal.toLocaleString()} kcal or meal ideas.
          </div>
        )}
        {messages.map(msg =>
          msg.role === 'user' ? (
            <div key={msg.id} className="flex justify-end">
              <div className="max-w-[82%] px-3.5 py-2.5 rounded-2xl rounded-br-sm bg-cobalt text-white text-xs font-medium leading-relaxed shadow-xs">
                {msg.text}
              </div>
            </div>
          ) : (
            <div key={msg.id} className="flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-obsidian text-cobalt-ice flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <div className="max-w-[84%] segment-card px-3.5 py-2.5 rounded-2xl rounded-bl-sm text-xs text-obsidian leading-relaxed">
                {msg.text}
              </div>
            </div>
          )
        )}
      </div>

      {/* ZONE C: QUICK PROMPT CHIPS & CHAT COMPOSER */}
      <div className="p-3 bg-white border-t-[1.5px] border-slate-200 space-y-2.5 shrink-0">
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 phone-scroll">
          {QUICK_TOPICS.map(topic => (
            <button
              key={topic}
              onClick={() => sendPrompt(topic)}
              className="px-2.5 py-1 rounded-full bg-frost border border-slate-200 hover:border-cobalt text-[11px] font-semibold text-obsidian whitespace-nowrap transition"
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
            placeholder="Ask about meals, macros, nutrition tips..."
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-frost border border-slate-200 text-xs font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:border-cobalt"
          />
          <button
            disabled={sending}
            onClick={() => sendPrompt()}
            className="w-10 h-10 rounded-xl bg-cobalt text-white flex items-center justify-center shrink-0 hover:bg-cobalt-deep transition"
          >
            <Send className="w-4 h-4 stroke-[2.2]" />
          </button>
        </div>
      </div>
    </div>
  );
}
