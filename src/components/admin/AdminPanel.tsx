import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import {
  ArrowDownCircle,
  ArrowLeft,
  ArrowUpCircle,
  Bell,
  Film,
  History,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { auth, db } from '../../lib/firebase';
import { bn, getAuthErrorMessage, safeImageUrl } from '../../lib/utils';
import type { AdminTab, SiteSettings } from '../../types';
import { BrandWordmark } from '../BrandWordmark';
import { AdminBanners } from './AdminBanners';
import { AdminChat } from './AdminChat';
import { AdminDashboard } from './AdminDashboard';
import { AdminDeposits, AdminWithdrawals } from './AdminFinance';
import { AdminMediaHistory } from './AdminMediaHistory';
import { AdminNotify } from './AdminNotify';
import { AdminSettings } from './AdminSettings';
import { AdminUsers } from './AdminUsers';
import { AdminVideos } from './AdminVideos';

interface AdminPanelProps {
  user: User | null;
  authReady: boolean;
  siteName?: string;
  logo?: string;
  onExitToSite: () => void;
  onVideosChanged?: () => void;
  onSettingsSaved: (updated: SiteSettings) => void;
}

const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dash', label: 'ড্যাশবোর্ড ওভারভিউ', icon: LayoutDashboard },
  { id: 'videos', label: 'ভিডিও ও ছবি নিয়ন্ত্রণ', icon: Film },
  { id: 'history', label: 'ভিডিও ও ছবি হিস্টোরি', icon: History },
  { id: 'banners', label: 'হিরো ব্যানার', icon: Images },
  { id: 'dep', label: 'ডিপোজিট রিকোয়েস্ট', icon: ArrowDownCircle },
  { id: 'wd', label: 'উইথড্র রিকোয়েস্ট', icon: ArrowUpCircle },
  { id: 'users', label: 'ইউজার তালিকা', icon: Users },
  { id: 'chat', label: 'লাইভ চ্যাট', icon: MessageCircle },
  { id: 'notify', label: 'নোটিফিকেশন বোর্ড', icon: Bell },
  { id: 'settings', label: 'সাইট সেটিংস', icon: Settings },
];

function getTabTitle(tab: AdminTab): string {
  return NAV_ITEMS.find((i) => i.id === tab)?.label || 'ড্যাশবোর্ড ওভারভিউ';
}

export function AdminPanel({
  user,
  authReady,
  siteName,
  logo,
  onExitToSite,
  onVideosChanged,
  onSettingsSaved,
}: AdminPanelProps) {
  const brandName = siteName?.trim() || 'Love♡Zone';
  const logoUrl = safeImageUrl(logo);
  const [adminCheckState, setAdminCheckState] = useState<
    'checking' | 'not_signed_in' | 'not_admin' | 'allowed'
  >('checking');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('dash');
  const [navOpen, setNavOpen] = useState(false);
  const [badges, setBadges] = useState({ dep: 0, wd: 0, chat: 0 });

  const PRIMARY_ADMIN_UID = '9UESmoniD1SmpkIQwRVEzFhChs63';

  useEffect(() => {
    if (!authReady) {
      setAdminCheckState('checking');
      return;
    }
    if (!user) {
      setAdminCheckState('not_signed_in');
      return;
    }
    if (user.uid === PRIMARY_ADMIN_UID) {
      setAdminCheckState('allowed');
      setLoginError('');
      return;
    }
    let active = true;
    setAdminCheckState('checking');
    getDoc(doc(db, 'admins', user.uid))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          setAdminCheckState('allowed');
          setLoginError('');
        } else {
          setAdminCheckState('not_admin');
        }
      })
      .catch(() => {
        if (!active) return;
        setAdminCheckState('not_admin');
      });
    return () => {
      active = false;
    };
  }, [user, authReady]);

  useEffect(() => {
    if (adminCheckState !== 'allowed') return;
    const u1 = onSnapshot(
      query(collection(db, 'deposits'), where('status', '==', 'pending')),
      (q) => setBadges((prev) => ({ ...prev, dep: q.size })),
      () => {}
    );
    const u2 = onSnapshot(
      query(collection(db, 'withdrawals'), where('status', '==', 'pending')),
      (q) => setBadges((prev) => ({ ...prev, wd: q.size })),
      () => {}
    );
    const u3 = onSnapshot(
      query(collection(db, 'chats'), where('unreadAdmin', '==', true)),
      (q) => setBadges((prev) => ({ ...prev, chat: q.size })),
      () => {}
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [adminCheckState]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
    } catch (err) {
      setLoginError(getAuthErrorMessage(err));
    } finally {
      setLoginBusy(false);
    }
  };

  if (adminCheckState === 'checking') {
    return (
      <div className="admin-shell flex min-h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/15 border-t-[#c084fc]" />
      </div>
    );
  }

  if (adminCheckState === 'not_signed_in' || adminCheckState === 'not_admin') {
    return (
      <div className="admin-shell flex min-h-screen items-center justify-center px-4 py-10">
        <div className="admin-card w-full max-w-[400px] rounded-2xl p-7">
          <div className="flex items-center justify-center">
            {logoUrl ? (
              <img src={logoUrl} alt={brandName} className="h-9 max-w-[180px] object-contain" />
            ) : (
              <BrandWordmark name={brandName} size="xl" tone="dark" />
            )}
          </div>
          <p className="mt-1.5 text-center text-xs font-medium text-[#b9a7c9]">
            অ্যাডমিন কন্ট্রোল প্যানেল
          </p>

          {adminCheckState === 'not_admin' && user ? (
            <div className="mt-5 space-y-3 text-center">
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3.5 text-sm font-medium text-rose-200">
                এই অ্যাকাউন্টে অ্যাডমিন প্যানেলে প্রবেশের অনুমতি নেই।
              </div>
              <p className="text-xs text-[#b9a7c9]">
                অ্যাডমিন প্যানেলে ঢুকতে অনুগ্রহ করে আপনার অ্যাডমিন ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => signOut(auth)}
                  className="admin-btn w-full cursor-pointer rounded-xl py-2.5 text-sm font-bold"
                >
                  অ্যাডমিন ইমেইল দিয়ে লগইন করুন
                </button>
                <button
                  type="button"
                  onClick={onExitToSite}
                  className="w-full cursor-pointer py-2 text-xs text-[#b9a7c9] hover:text-white"
                >
                  ← মূল সাইটে ফিরুন
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="mt-5 space-y-3">
              <label className="block text-sm text-[#cbbbe0]">
                ইমেইল (Gmail)
                <input
                  type="email"
                  required
                  autoComplete="username"
                  placeholder="admin@gmail.com"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="admin-input mt-1 w-full rounded-xl px-3.5 py-2.5 outline-none"
                />
              </label>

              <label className="block text-sm text-[#cbbbe0]">
                পাসওয়ার্ড
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="admin-input mt-1 w-full rounded-xl px-3.5 py-2.5 outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={loginBusy}
                className="admin-btn mt-1 w-full cursor-pointer rounded-xl py-2.5 text-sm font-bold"
              >
                {loginBusy ? 'যাচাই হচ্ছে...' : 'লগইন'}
              </button>

              {loginError && (
                <p className="text-center text-xs text-rose-300">{loginError}</p>
              )}

              <button
                type="button"
                onClick={onExitToSite}
                className="mt-2 block w-full cursor-pointer text-center text-xs text-[#b9a7c9] hover:text-white"
              >
                ← মূল সাইটে ফিরুন
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="admin-shell flex min-h-screen">
      {/* Mobile backdrop */}
      {navOpen && (
        <div
          onClick={() => setNavOpen(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Deep Plum Sidebar (matching Image 2) */}
      <aside
        className={`fixed inset-y-0 left-0 z-[60] flex w-[264px] flex-none flex-col overflow-y-auto overscroll-contain border-r border-white/10 bg-[#241630] pb-6 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          navOpen ? 'translate-x-0 shadow-[12px_0_40px_rgba(0,0,0,0.65)]' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
          <div className="flex items-center gap-2">
            {logoUrl ? (
              <img src={logoUrl} alt={brandName} className="h-7 max-w-[150px] object-contain" />
            ) : (
              <BrandWordmark name={brandName} size="lg" tone="dark" />
            )}
          </div>
          <button
            type="button"
            onClick={() => setNavOpen(false)}
            aria-label="বন্ধ করুন"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#b9a7c9] hover:bg-white/10 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const count =
              item.id === 'dep'
                ? badges.dep
                : item.id === 'wd'
                ? badges.wd
                : item.id === 'chat'
                ? badges.chat
                : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setNavOpen(false);
                }}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] transition ${
                  active
                    ? 'admin-nav-active font-bold text-white'
                    : 'font-medium text-[#d8cae8] hover:bg-white/6 hover:text-white'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.id === 'chat' ? (
                  <span className="ml-auto rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold tracking-wider text-emerald-300">
                    {count > 0 ? bn(count) : 'LIVE'}
                  </span>
                ) : count > 0 ? (
                  <span className="ml-auto rounded-full bg-[#e14141] px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                    {bn(count)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Bottom Actions */}
        <div className="mt-2 space-y-1 border-t border-white/10 px-3 pt-3">
          <button
            type="button"
            onClick={onExitToSite}
            className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-[#d8cae8] transition hover:bg-white/6 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" /> মূল সাইট দেখুন
          </button>
          <button
            type="button"
            onClick={() => {
              setNavOpen(false);
              signOut(auth);
            }}
            className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-[#d8cae8] transition hover:bg-rose-500/15 hover:text-rose-200"
          >
            <LogOut className="h-4 w-4" /> লগআউট
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="min-w-0 flex-1">
        {/* Mobile topbar */}
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/10 bg-[#1b1123]/92 px-3.5 py-2.5 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setNavOpen(true)}
            aria-label="মেনু"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-[#241630] text-white"
          >
            <Menu className="h-5 w-5" />
          </button>
          <b className="truncate text-sm font-bold text-white">{getTabTitle(activeTab)}</b>
          <BrandWordmark name={brandName} size="sm" tone="dark" className="ml-auto" />
        </header>

        <div className="mx-auto max-w-[1220px] p-4 sm:p-6 lg:p-7">
          {activeTab === 'dash' && (
            <AdminDashboard
              badges={badges}
              adminUid={user?.uid}
              onQuickAddVideo={() => setActiveTab('videos')}
            />
          )}
          {activeTab === 'videos' && (
            <AdminVideos
              onVideosChanged={onVideosChanged}
              onViewHistory={() => setActiveTab('history')}
            />
          )}
          {activeTab === 'history' && <AdminMediaHistory onVideosChanged={onVideosChanged} />}
          {activeTab === 'banners' && <AdminBanners onSettingsSaved={onSettingsSaved} />}
          {activeTab === 'dep' && user && <AdminDeposits adminUser={user} />}
          {activeTab === 'wd' && user && <AdminWithdrawals adminUser={user} />}
          {activeTab === 'users' && <AdminUsers />}
          {activeTab === 'notify' && <AdminNotify />}
          {activeTab === 'chat' && <AdminChat />}
          {activeTab === 'settings' && (
            <AdminSettings onSettingsSaved={onSettingsSaved} adminUid={user?.uid} />
          )}
        </div>
      </div>
    </div>
  );
}
