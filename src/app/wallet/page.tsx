'use client';

import React, { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { Wallet, WalletTransaction } from '@/types/marketplace';
import { Wallet as WalletIcon, Lock, ArrowDownLeft, ArrowUpRight, History } from 'lucide-react';

export default function WalletPage() {
  const supabase = createClient();

  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [txs, setTxs] = useState<WalletTransaction[]>([]);
  const [amount, setAmount] = useState<number>(1000);
  const [method, setMethod] = useState('Telebirr');
  const [reference, setReference] = useState('');
  const [mode, setMode] = useState<'deposit' | 'withdrawal'>('deposit');
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadWallet();
  }, []);

  async function loadWallet() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }

    const { data: wData } = await supabase
      .from('wallets')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (wData) setWallet(wData as Wallet);

    const { data: tData } = await supabase
      .from('wallet_transactions')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    setTxs((tData as WalletTransaction[]) || []);
    setLoading(false);
  }

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !wallet) return;

    if (amount <= 0) {
      alert('Enter a valid positive amount.');
      return;
    }

    if (mode === 'withdrawal' && amount > wallet.available_balance) {
      alert('Insufficient available balance for withdrawal.');
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.from('wallet_transactions').insert({
      wallet_id: wallet.id,
      user_id: user.id,
      type: mode,
      amount,
      status: 'pending',
      payment_method: method,
      reference_code: reference || `${mode.toUpperCase()}-${Date.now()}`,
    });

    setSubmitting(false);
    if (error) {
      alert(error.message);
      return;
    }

    setReference('');
    alert(`${mode === 'deposit' ? 'Deposit' : 'Withdrawal'} request submitted! Pending admin verification.`);
    loadWallet();
  }

  if (loading) {
    return <div className="max-w-6xl mx-auto p-10 text-slate-400">Loading wallet...</div>;
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-white">Escrow Wallet &amp; Transactions</h1>
        <p className="text-sm text-slate-400">
          Manage your available ETB balance, locked escrow funds, and Telebirr / CBE / Chapa transfers.
        </p>
      </div>

      {/* Balances */}
      <div className="grid sm:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
            <span>Available Balance</span>
            <WalletIcon className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="text-3xl font-extrabold text-emerald-400">
            {(wallet?.available_balance ?? 0).toLocaleString()} {wallet?.currency || 'ETB'}
          </div>
          <p className="text-xs text-slate-500">Ready to lock in escrow or withdraw to your bank/mobile money.</p>
        </div>

        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
            <span>Locked in Escrow</span>
            <Lock className="w-5 h-5 text-amber-400" />
          </div>
          <div className="text-3xl font-extrabold text-amber-400">
            {(wallet?.escrow_balance ?? 0).toLocaleString()} {wallet?.currency || 'ETB'}
          </div>
          <p className="text-xs text-slate-500">Protected until account handover is confirmed by the buyer.</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-8">
        {/* Deposit / Withdrawal Form */}
        <form
          onSubmit={handleRequest}
          className="lg:col-span-1 p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 h-fit"
        >
          <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setMode('deposit')}
              className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 ${
                mode === 'deposit' ? 'bg-emerald-600 text-white' : 'text-slate-400'
              }`}
            >
              <ArrowDownLeft className="w-4 h-4" /> Deposit
            </button>
            <button
              type="button"
              onClick={() => setMode('withdrawal')}
              className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 ${
                mode === 'withdrawal' ? 'bg-blue-600 text-white' : 'text-slate-400'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" /> Withdraw
            </button>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Amount (ETB)</label>
            <input
              type="number"
              required
              min={50}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Payment Channel</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
            >
              <option value="Telebirr">Telebirr</option>
              <option value="CBE Birr / Bank">Commercial Bank of Ethiopia (CBE)</option>
              <option value="Chapa">Chapa Checkout</option>
              <option value="Abyssinia / Dashen">Bank Transfer (Abyssinia / Dashen)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">
              {mode === 'deposit' ? 'Transaction Receipt / Ref ID' : 'Receiving Account / Phone'}
            </label>
            <input
              type="text"
              required
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder={mode === 'deposit' ? 'e.g., FT26338X912' : 'e.g., 0911234567 or CBE Acc'}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 font-semibold text-sm text-white transition"
          >
            {submitting
              ? 'Submitting...'
              : mode === 'deposit'
              ? 'Submit Deposit Request'
              : 'Request Withdrawal'}
          </button>
        </form>

        {/* Transaction History */}
        <div className="lg:col-span-2 p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <History className="w-5 h-5 text-blue-400" /> Recent Transactions
          </h2>

          {txs.length === 0 ? (
            <div className="text-sm text-slate-400 py-8 text-center">No wallet transactions yet.</div>
          ) : (
            <div className="divide-y divide-slate-800">
              {txs.map((tx) => (
                <div key={tx.id} className="py-3.5 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <div className="font-semibold text-white capitalize">
                      {tx.type.replace('_', ' ')} •{' '}
                      <span className="text-xs text-slate-400">{tx.payment_method || 'System'}</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      Ref: {tx.reference_code || tx.id.slice(0, 8)} •{' '}
                      {new Date(tx.created_at).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-white">{tx.amount.toLocaleString()} ETB</div>
                    <span
                      className={`inline-block text-[11px] font-semibold uppercase px-2 py-0.5 rounded ${
                        tx.status === 'completed' || tx.status === 'approved'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : tx.status === 'rejected'
                          ? 'bg-red-500/15 text-red-400'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {tx.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
