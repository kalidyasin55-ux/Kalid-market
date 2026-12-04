'use client';

import React, { useState } from 'react';
import { Sparkles, X, Send } from 'lucide-react';

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
}

export default function GeminiSupportWidget() {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<'en' | 'am'>('am');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      text: 'ሰላም! እኔ የ KALID MARKETPLACE AI ረዳት ነኝ። ስለ Escrow፣ ዋሌት (Telebirr/CBE)፣ ወይም አካውንት ግዢና ሽያጭ በአማርኛ ወይም በእንግሊዝኛ ይጠይቁኝ።',
    },
  ]);

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userText = input.trim();
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: userText }]);
    setLoading(true);

    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'support_assistant',
          language: lang,
          payload: { message: userText },
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply || data.error || 'Sorry, no response received.',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: 'Network error while contacting Gemini AI.' },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 px-4 py-3 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white shadow-xl font-semibold text-sm transition"
        >
          <Sparkles className="w-4 h-4" />
          AI Support
        </button>
      ) : (
        <div className="w-80 sm:w-96 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span className="text-sm font-bold text-white">Kalid AI Assistant</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setLang(lang === 'am' ? 'en' : 'am')}
                className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-indigo-300 font-semibold"
              >
                {lang === 'am' ? 'አማርኛ' : 'English'}
              </button>
              <button
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-white p-1"
                aria-label="Close AI Support"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-3 space-y-2.5 max-h-80 overflow-y-auto text-xs">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`p-2.5 rounded-xl whitespace-pre-wrap leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-blue-600 text-white ml-6'
                    : 'bg-slate-800 text-slate-100 mr-6'
                }`}
              >
                {m.text}
              </div>
            ))}
            {loading && (
              <div className="text-slate-400 italic px-2">Gemini AI is thinking...</div>
            )}
          </div>

          <form onSubmit={handleAsk} className="p-2.5 border-t border-slate-800 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={lang === 'am' ? 'ጥያቄዎን ይጻፉ...' : 'Ask about escrow, wallet...'}
              className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white"
              aria-label="Send question"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
