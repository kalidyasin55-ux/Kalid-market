'use client';

import React, { useEffect, useState, useRef } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { Conversation, Message } from '@/types/marketplace';
import { MessageSquare, Send, ShieldAlert } from 'lucide-react';

export default function MessagesPage() {
  const supabase = createClient();

  const [userId, setUserId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    initChat();
  }, []);

  useEffect(() => {
    if (!activeConv) return;
    loadMessages(activeConv.id);

    const channel = supabase
      .channel(`room-${activeConv.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${activeConv.id}`,
        },
        (payload) => {
          setMessages((prev) => {
            const exists = prev.some((m) => m.id === (payload.new as Message).id);
            return exists ? prev : [...prev, payload.new as Message];
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeConv?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function initChat() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    const { data } = await supabase
      .from('conversations')
      .select('*, listings(title, platform)')
      .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`)
      .order('last_message_at', { ascending: false });

    const list = (data as Conversation[]) || [];
    setConversations(list);

    const params = new URLSearchParams(window.location.search);
    const paramId = params.get('id');
    if (paramId) {
      const found = list.find((c) => c.id === paramId);
      if (found) setActiveConv(found);
      else if (list.length > 0) setActiveConv(list[0]);
    } else if (list.length > 0) {
      setActiveConv(list[0]);
    }
  }

  async function loadMessages(convId: string) {
    const { data } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true });

    setMessages((data as Message[]) || []);
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!newMessage.trim() || !activeConv || !userId) return;
    setSending(true);

    const content = newMessage.trim();
    setNewMessage('');

    const { error } = await supabase.from('messages').insert({
      conversation_id: activeConv.id,
      sender_id: userId,
      sender_role: 'user',
      content,
    });

    await supabase
      .from('conversations')
      .update({ last_message_at: new Date().toISOString() })
      .eq('id', activeConv.id);

    setSending(false);
    if (error) alert(error.message);
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-2xl font-bold text-white mb-6">Real-Time Trade Messages</h1>

      <div className="grid md:grid-cols-3 gap-6 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden min-h-[540px]">
        {/* Conversations List */}
        <div className="border-r border-slate-800 p-4 space-y-2">
          <div className="text-xs font-semibold uppercase text-slate-400 px-2 pb-2">
            Active Threads ({conversations.length})
          </div>
          {conversations.length === 0 ? (
            <div className="p-4 text-xs text-slate-500">
              No conversations yet. Click &ldquo;Chat Seller&rdquo; on any marketplace listing.
            </div>
          ) : (
            conversations.map((conv) => {
              const isSelected = activeConv?.id === conv.id;
              return (
                <button
                  key={conv.id}
                  onClick={() => setActiveConv(conv)}
                  className={`w-full text-left p-3.5 rounded-xl transition space-y-1 ${
                    isSelected ? 'bg-blue-600/20 border border-blue-500/40' : 'hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-400">
                      {conv.listings?.platform || 'Trade Room'}
                    </span>
                    {conv.admin_intervened && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                        Admin Joined
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-white truncate">
                    {conv.listings?.title || `Thread #${conv.id.slice(0, 8)}`}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Chat Window */}
        <div className="md:col-span-2 flex flex-col justify-between">
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 text-sm p-8">
              <MessageSquare className="w-10 h-10 mb-2 opacity-40" />
              Select a conversation to start chatting.
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/50">
                <div>
                  <div className="font-bold text-white text-sm">
                    {activeConv.listings?.title || 'Escrow Trade Chat'}
                  </div>
                  <div className="text-xs text-slate-400">
                    Keep account handover &amp; proof inside this room for escrow protection.
                  </div>
                </div>
                {activeConv.admin_intervened && (
                  <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5" /> Super Admin Active
                  </span>
                )}
              </div>

              <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[380px]">
                {messages.map((msg) => {
                  const mine = msg.sender_id === userId;
                  const isAdminMsg = msg.is_admin_intervention || msg.sender_role === 'admin';
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                          isAdminMsg
                            ? 'bg-amber-500/20 border border-amber-500/50 text-amber-100'
                            : mine
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-800 text-slate-100'
                        }`}
                      >
                        {isAdminMsg && (
                          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                            Super Admin Mediation
                          </div>
                        )}
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                        <div className="text-[10px] opacity-60 mt-1 text-right">
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <form onSubmit={handleSend} className="p-4 border-t border-slate-800 flex gap-2">
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Write your message..."
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" /> Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
