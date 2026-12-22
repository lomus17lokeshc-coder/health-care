import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, ShieldCheck, Loader2 } from 'lucide-react';
import { api, getApiError } from '../api/client';

const QUICK_QUESTIONS = [
  'What is my token number and position?',
  'What is my estimated waiting time?',
  'Which doctors are available right now?',
  'Where is the General Medicine room?',
];

export function QueueAiPage() {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hi! I am your CareQueue Assistant. I read your live token and hospital department data directly from our database — I never guess or share other patients’ info. How can I help?',
      engine: 'Verified Local Tool Engine',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setSending(true);
    try {
      const { data } = await api.post('/ai/queue/chat', { message: trimmed });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply,
          engine: data.engine,
          tools: data.verifiedToolsUsed,
          time: data.snapshotTime,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: getApiError(err, 'Could not reach queue assistant right now.'), isError: true },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-4">
      <div className="card p-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-brand-600 text-white flex items-center justify-center">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Queue AI Assistant</h1>
            <p className="text-xs text-slate-600 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Connected to your authenticated live records only.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            disabled={sending}
            onClick={() => sendMessage(q)}
            className="px-3 py-2 rounded-full bg-white hover:bg-brand-50 border border-slate-200 hover:border-brand-300 text-xs font-semibold text-slate-700 transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="card p-4 sm:p-5 h-[440px] flex flex-col">
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.role === 'assistant' && (
                <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm whitespace-pre-line leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-slate-900 text-white'
                    : m.isError
                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                    : 'bg-slate-100 text-slate-900 border border-slate-200'
                }`}
              >
                {m.text}
                {m.engine && (
                  <div className="text-[10px] text-slate-500 mt-2 pt-1.5 border-t border-slate-200/70">
                    Source: {m.engine}
                    {m.tools?.length ? ` • Tools: ${m.tools.join(', ')}` : ''}
                  </div>
                )}
              </div>
              {m.role === 'user' && (
                <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-brand-600" />
              Checking live queue data...
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="pt-3 mt-3 border-t border-slate-200 flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your token, wait time, or doctor availability..."
            className="input-field"
          />
          <button type="submit" disabled={sending || !input.trim()} className="btn-primary !px-5 shrink-0">
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
