'use client';

import React, { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { Profile, WalletTransaction, Dispute, Conversation } from '@/types/marketplace';
import {
  ShieldAlert, Users, Wallet, Scale, MessageSquare, Sparkles, CheckCircle, XCircle
} from 'lucide-react';

export default function AdminPage() {
  const supabase = createClient();

  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [tab, setTab] = useState<'users' | 'finance' | 'disputes' | 'chats'>('disputes');
  const [users, setUsers] = useState<Profile[]>([]);
  const [txs, setTxs] = useState<WalletTransaction[]>([]);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [aiSummaries, setAiSummaries] = useState<Record<string, string>>({});
  const [loadingAi, setLoadingAi] = useState<string | null>(null);
  const [interventionText, setInterventionText] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAdminData();
  }, []);

  async function loadAdminData() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }

    const { data: me } = await supabase.from('profiles').select('*').eq('id', user.id).single();
    setCurrentUser(me as Profile);

    if (!me || !['moderator', 'admin', 'super_admin'].includes(me.role)) {
      setLoading(false);
      return;
    }

    const [uRes, tRes, dRes, cRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('wallet_transactions').select('*').order('created_at', { ascending: false }),
      supabase.from('disputes').select('*').order('created_at', { ascending: false }),
      supabase.from('conversations').select('*').order('last_message_at', { ascending: false }),
    ]);

    setUsers((uRes.data as Profile[]) || []);
    setTxs((tRes.data as WalletTransaction[]) || []);
    setDisputes((dRes.data as Dispute[]) || []);
    setConversations((cRes.data as Conversation[]) || []);
    setLoading(false);
  }

  async function handleTransactionDecision(txId: string, approve: boolean) {
    const fn = approve ? 'approve_wallet_transaction' : 'reject_wallet_transaction';
    const { error } = await supabase.rpc(fn, {
      p_tx_id: txId,
      p_admin_notes: approve ? 'Verified by Admin' : 'Rejected by Admin',
    });
    if (error) alert(error.message);
    else loadAdminData();
  }

  async function handleRoleChange(targetUser: Profile, newRole: Profile['role']) {
    const res = await fetch('/api/admin/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_user_role',
        payload: {
          target_user_id: targetUser.id,
          role: newRole,
          is_suspended: targetUser.is_suspended,
          is_verified: targetUser.is_verified,
          permissions: targetUser.permissions || [],
        },
      }),
    });
    const data = await res.json();
    if (data.error) alert(data.error);
    else loadAdminData();
  }

  async function handleAiSummarizeDispute(dispute: Dispute) {
    setLoadingAi(dispute.id);
    try {
      const { data: order } = await supabase
        .from('orders')
        .select('amount')
        .eq('id', dispute.order_id)
        .single();

      let transcript = '';
      if (dispute.conversation_id) {
        const { data: msgs } = await supabase
          .from('messages')
          .select('sender_role, content, created_at')
          .eq('conversation_id', dispute.conversation_id)
          .order('created_at', { ascending: true });
        transcript = (msgs || [])
          .map((m) => `[${m.sender_role}]: ${m.content}`)
          .join('\n');
      }

      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'admin_summarize_dispute',
          payload: {
            reason: dispute.reason,
            amount: order?.amount ?? 0,
            transcript,
          },
        }),
      });
      const data = await res.json();
      if (data.reply) {
        setAiSummaries((prev) => ({ ...prev, [dispute.id]: data.reply }));
      } else if (data.error) {
        alert(data.error);
      }
    } finally {
      setLoadingAi(null);
    }
  }

  async function handleResolveDispute(dispute: Dispute, decision: 'resolved_seller' | 'resolved_buyer') {
    const notes = prompt('Enter resolution notes for the audit log:') || 'Resolved by Super Admin';
    const res = await fetch('/api/admin/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'resolve_dispute',
        payload: {
          dispute_id: dispute.id,
          order_id: dispute.order_id,
          decision,
          resolution_notes: notes,
          ai_summary: aiSummaries[dispute.id] || dispute.ai_summary || '',
        },
      }),
    });
    const data = await res.json();
    if (data.error) alert(data.error);
    else loadAdminData();
  }

  async function handleAdminIntervene(convId: string) {
    const text = interventionText[convId]?.trim();
    if (!text) return;
    const res = await fetch('/api/admin/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'intervene_chat',
        payload: { conversation_id: convId, content: text },
      }),
    });
    const data = await res.json();
    if (data.error) alert(data.error);
    else {
      setInterventionText((prev) => ({ ...prev, [convId]: '' }));
      alert('Admin intervention message sent to buyer & seller.');
      loadAdminData();
    }
  }

  if (loading) {
    return <div className="max-w-7xl mx-auto p-10 text-slate-400">Loading Super Admin Control Panel...</div>;
  }

  if (!currentUser || !['moderator', 'admin', 'super_admin'].includes(currentUser.role)) {
    return (
      <div className="max-w-xl mx-auto my-20 p-8 rounded-2xl bg-slate-900 border border-red-500/30 text-center space-y-3">
        <ShieldAlert className="w-12 h-12 text-red-400 mx-auto" />
        <h1 className="text-xl font-bold text-white">Access Denied</h1>
        <p className="text-sm text-slate-400">
          This control panel is restricted to authorized Moderators, Admins, and Super Admins.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Role: {currentUser.role.replace('_', ' ')}
          </span>
          <h1 className="text-3xl font-bold text-white">KALID SUPER ADMIN SYSTEM</h1>
        </div>

        <div className="flex flex-wrap gap-2 bg-slate-900 p-1.5 rounded-xl border border-slate-800">
          <button
            onClick={() => setTab('disputes')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
              tab === 'disputes' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Scale className="w-4 h-4" /> Disputes ({disputes.length})
          </button>
          <button
            onClick={() => setTab('finance')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
              tab === 'finance' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Wallet className="w-4 h-4" /> Deposits &amp; Withdrawals ({txs.length})
          </button>
          <button
            onClick={() => setTab('chats')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
              tab === 'chats' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <MessageSquare className="w-4 h-4" /> Chat Mediation ({conversations.length})
          </button>
          <button
            onClick={() => setTab('users')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
              tab === 'users' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" /> Users &amp; RBAC ({users.length})
          </button>
        </div>
      </div>

      {/* Disputes Tab */}
      {tab === 'disputes' && (
        <div className="space-y-4">
          {disputes.length === 0 ? (
            <div className="p-8 bg-slate-900 border border-slate-800 rounded-2xl text-sm text-slate-400">
              No active or past disputes.
            </div>
          ) : (
            disputes.map((d) => (
              <div key={d.id} className="p-6 bg-slate-900 border border-slate-800 rounded-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded bg-amber-500/15 text-amber-300">
                      {d.status}
                    </span>
                    <h3 className="text-lg font-bold text-white mt-1">Dispute #{d.id.slice(0, 8)}</h3>
                    <p className="text-sm text-slate-300 mt-1">{d.reason}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleAiSummarizeDispute(d)}
                      disabled={loadingAi === d.id}
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Sparkles className="w-4 h-4" />
                      {loadingAi === d.id ? 'Analyzing...' : 'Gemini AI Case Analysis'}
                    </button>
                    {d.status === 'open' && (
                      <>
                        <button
                          onClick={() => handleResolveDispute(d, 'resolved_seller')}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                        >
                          Release to Seller
                        </button>
                        <button
                          onClick={() => handleResolveDispute(d, 'resolved_buyer')}
                          className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                        >
                          Refund Buyer
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {(aiSummaries[d.id] || d.ai_summary) && (
                  <div className="p-4 rounded-xl bg-indigo-950/50 border border-indigo-500/30 text-xs text-indigo-100 whitespace-pre-wrap leading-relaxed">
                    <div className="font-bold text-indigo-300 mb-1">Gemini Trust &amp; Safety Assessment:</div>
                    {aiSummaries[d.id] || d.ai_summary}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Finance Tab */}
      {tab === 'finance' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="divide-y divide-slate-800">
            {txs.map((tx) => (
              <div key={tx.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm">
                <div>
                  <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-slate-800 text-blue-400 mr-2">
                    {tx.type}
                  </span>
                  <span className="font-bold text-white">{tx.amount.toLocaleString()} ETB</span>
                  <span className="text-xs text-slate-400 ml-2">
                    via {tx.payment_method} • Ref: {tx.reference_code}
                  </span>
                  <div className="text-xs text-slate-500 mt-0.5">Status: {tx.status}</div>
                </div>
                {tx.status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleTransactionDecision(tx.id, true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <CheckCircle className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      onClick={() => handleTransactionDecision(tx.id, false)}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Chat Mediation Tab */}
      {tab === 'chats' && (
        <div className="space-y-4">
          {conversations.map((c) => (
            <div key={c.id} className="p-5 bg-slate-900 border border-slate-800 rounded-2xl space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Conversation #{c.id.slice(0, 8)} • Status: {c.status}</span>
                {c.admin_intervened && (
                  <span className="text-amber-400 font-semibold">Admin Intervened</span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={interventionText[c.id] || ''}
                  onChange={(e) => setInterventionText((prev) => ({ ...prev, [c.id]: e.target.value }))}
                  placeholder="Send official Super Admin mediation message into this chat..."
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white"
                />
                <button
                  onClick={() => handleAdminIntervene(c.id)}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold"
                >
                  Intervene
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Users & RBAC Tab */}
      {tab === 'users' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl divide-y divide-slate-800">
          {users.map((u) => (
            <div key={u.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
              <div>
                <div className="font-bold text-white">{u.full_name || u.email}</div>
                <div className="text-xs text-slate-400">{u.email}</div>
              </div>
              <select
                value={u.role}
                disabled={currentUser.role !== 'super_admin'}
                onChange={(e) => handleRoleChange(u, e.target.value as Profile['role'])}
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white"
              >
                {['user', 'seller', 'moderator', 'admin', 'super_admin'].map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
