'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { Profile } from '@/types/marketplace';
import { ShieldCheck, LogOut, Menu, X } from 'lucide-react';

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    loadUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      loadUser();
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  async function loadUser() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setProfile(null);
      return;
    }

    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (data) setProfile(data as Profile);
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    setProfile(null);
    router.push('/');
    router.refresh();
  }

  const navLinks = [
    { href: '/marketplace', label: 'Marketplace' },
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/wallet', label: 'Wallet' },
    { href: '/messages', label: 'Messages' },
  ];

  const isAdmin = profile && ['moderator', 'admin', 'super_admin'].includes(profile.role);

  return (
    <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-extrabold text-white tracking-tight text-lg">
          <ShieldCheck className="w-6 h-6 text-blue-500" />
          <span>KALID <span className="text-blue-400">MARKET</span></span>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`transition ${
                pathname === item.href ? 'text-blue-400 font-semibold' : 'text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </Link>
          ))}
          {isAdmin && (
            <Link
              href="/admin"
              className={`transition ${
                pathname === '/admin' ? 'text-amber-400 font-semibold' : 'text-amber-300/80 hover:text-amber-300'
              }`}
            >
              Super Admin
            </Link>
          )}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          {profile ? (
            <>
              <span className="text-xs text-slate-400 max-w-[160px] truncate">
                {profile.full_name || profile.email}
              </span>
              <button
                onClick={handleSignOut}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </>
          ) : (
            <Link
              href="/auth"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition"
            >
              Sign In / Join
            </Link>
          )}
        </div>

        <button
          onClick={() => setMenuOpen(!menuOpen)}
          className="md:hidden p-2 text-slate-300 hover:text-white"
          aria-label="Toggle Menu"
        >
          {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {menuOpen && (
        <div className="md:hidden bg-slate-900 border-b border-slate-800 px-4 py-4 space-y-3 text-sm">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              className="block py-1 text-slate-200 hover:text-blue-400"
            >
              {item.label}
            </Link>
          ))}
          {isAdmin && (
            <Link
              href="/admin"
              onClick={() => setMenuOpen(false)}
              className="block py-1 text-amber-300 font-semibold"
            >
              Super Admin
            </Link>
          )}
          <div className="pt-2 border-t border-slate-800">
            {profile ? (
              <button
                onClick={() => {
                  setMenuOpen(false);
                  handleSignOut();
                }}
                className="w-full py-2 rounded-xl bg-slate-800 text-xs font-semibold text-white"
              >
                Sign Out
              </button>
            ) : (
              <Link
                href="/auth"
                onClick={() => setMenuOpen(false)}
                className="block text-center py-2 rounded-xl bg-blue-600 text-xs font-semibold text-white"
              >
                Sign In / Join
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
