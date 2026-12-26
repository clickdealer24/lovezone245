import { useCallback, useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { Copy, ExternalLink, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import firestoreRulesText from '../../../firestore.rules?raw';
import { apiGetAdminVideos } from '../../lib/api';
import { db } from '../../lib/firebase';
import { bn, copyText, money } from '../../lib/utils';
import { useToast } from '../ToastProvider';

interface AdminDashboardProps {
  badges: { dep: number; wd: number; chat: number };
  adminUid?: string;
  onQuickAddVideo: () => void;
}

interface DashboardStats {
  totalMedia: number;
  fullVideos: number;
  shorts: number;
  images: number;
  freeItems: number;
  paidItems: number;
  dlEnabled: number;
  totalViews: number;
  users: number;
  deposits: number;
  salesAmount: number;
  salesCount: number;
}

const EMPTY_STATS: DashboardStats = {
  totalMedia: 0,
  fullVideos: 0,
  shorts: 0,
  images: 0,
  freeItems: 0,
  paidItems: 0,
  dlEnabled: 0,
  totalViews: 0,
  users: 0,
  deposits: 0,
  salesAmount: 0,
  salesCount: 0,
};

export function AdminDashboard({ badges, adminUid, onQuickAddVideo }: AdminDashboardProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isPermissionError, setIsPermissionError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [stats, setStats] = useState<DashboardStats>(EMPTY_STATS);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError('');
    setIsPermissionError(false);

    let mediaStats = {
      totalMedia: 0,
      fullVideos: 0,
      shorts: 0,
      images: 0,
      freeItems: 0,
      paidItems: 0,
      dlEnabled: 0,
      totalViews: 0,
    };

    try {
      const vids = await apiGetAdminVideos();
      mediaStats.totalMedia = vids.length;
      for (const v of vids) {
        if (v.platform === 'image') mediaStats.images++;
        else if (v.ratio === '9/16') mediaStats.shorts++;
        else mediaStats.fullVideos++;

        if (v.paid) mediaStats.paidItems++;
        else mediaStats.freeItems++;

        if (v.allowDownload !== false) mediaStats.dlEnabled++;
        mediaStats.totalViews += Number(v.views) || 0;
      }
    } catch {
      // Keep zeroed media counts if backend call fails
    }

    try {
      const [usrSnap, depSnap, purSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(1000))),
        getDocs(query(collection(db, 'deposits'), where('status', '==', 'approved'))),
        getDocs(collection(db, 'purchases')),
      ]);
      let depTotal = 0;
      depSnap.forEach((d) => {
        depTotal += Number(d.data().amount) || 0;
      });
      let salesTotal = 0;
      purSnap.forEach((d) => {
        salesTotal += Number(d.data().price) || 0;
      });
      setStats({
        ...mediaStats,
        users: usrSnap.size,
        deposits: depTotal,
        salesAmount: salesTotal,
        salesCount: purSnap.size,
      });
    } catch (e) {
      setStats({ ...EMPTY_STATS, ...mediaStats });
      const errObj = e as { code?: string; message?: string };
      const msg = errObj?.message || 'লোড হয়নি';
      const permDenied =
        errObj?.code === 'permission-denied' ||
        /missing or insufficient permissions/i.test(msg);
      setIsPermissionError(permDenied);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadTick;
    void loadStats();
  }, [loadStats, reloadTick]);

  // 12 solid flat color-blocked tiles mirroring reference Image 2 palette with real VIDORA stats
  const tiles = [
    { value: bn(stats.totalMedia), label: 'মোট ভিডিও ও ছবি', bg: 'bg-[#0f1257]', tx: 'text-white' },
    { value: bn(badges.dep), label: 'অপেক্ষমাণ ডিপোজিট', bg: 'bg-[#6b7280]', tx: 'text-white' },
    { value: bn(badges.wd), label: 'অপেক্ষমাণ উইথড্র', bg: 'bg-[#facc15]', tx: 'text-[#171204]' },
    { value: bn(badges.chat), label: 'অপঠিত চ্যাট', bg: 'bg-[#e14141]', tx: 'text-white' },
    { value: bn(stats.fullVideos), label: 'পূর্ণ ভিডিও (১৬:৯)', bg: 'bg-[#06b6d4]', tx: 'text-[#051d24]' },
    { value: bn(stats.shorts), label: 'শর্টস (৯:১৬)', bg: 'bg-[#050507]', tx: 'text-white' },
    { value: bn(stats.images), label: 'সরাসরি ছবি', bg: 'bg-[#059669]', tx: 'text-white' },
    { value: bn(stats.totalViews), label: 'মোট ভিউ', bg: 'bg-[#1d4ed8]', tx: 'text-white' },
    { value: bn(stats.users), label: 'মোট ইউজার', bg: 'bg-[#15803d]', tx: 'text-white' },
    { value: bn(stats.freeItems), label: 'ফ্রি কন্টেন্ট', bg: 'bg-[#374151]', tx: 'text-white' },
    { value: bn(stats.paidItems), label: 'পেইড কন্টেন্ট', bg: 'bg-[#991b1b]', tx: 'text-white' },
    { value: bn(stats.dlEnabled), label: 'ডাউনলোড চালু', bg: 'bg-[#ef4444]', tx: 'text-white' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header Row matching Image 2 */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-extrabold tracking-wide text-white sm:text-3xl">
            ড্যাশবোর্ড ওভারভিউ
          </h2>
          <p className="mt-0.5 text-sm text-[#b9a7c9]">
            ভিডিও, ছবি, ইউজার এবং লেনদেনের সামগ্রিক পরিসংখ্যান
          </p>
        </div>

        <button
          type="button"
          onClick={onQuickAddVideo}
          className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#facc15] px-5 text-sm font-extrabold text-[#1a1306] shadow-[0_8px_22px_rgba(250,204,21,0.28)] transition hover:brightness-105 active:scale-[0.98]"
        >
          <Plus className="h-4.5 w-4.5 stroke-[2.5]" />
          <span>নতুন ভিডিও যোগ করুন</span>
        </button>
      </div>

      {/* 12 Solid Color-Blocked KPI Tiles */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="admin-skeleton h-[108px] rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
          {tiles.map((t) => (
            <div
              key={t.label}
              className={`${t.bg} ${t.tx} flex min-h-[108px] flex-col justify-between rounded-xl p-5 shadow-[0_10px_24px_rgba(0,0,0,0.26)] transition duration-150 hover:-translate-y-0.5`}
            >
              <div className="text-3xl font-extrabold leading-none tabular-nums sm:text-4xl">
                {t.value}
              </div>
              <div className="mt-3 text-[13px] font-bold opacity-95">{t.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Bottom 3 Summary Cards matching Image 2 */}
      <div className="grid gap-3.5 sm:grid-cols-3 sm:gap-4">
        <div className="admin-card rounded-xl p-5">
          <div className="text-xs font-semibold text-[#b9a7c9]">মোট ডিপোজিট (অনুমোদিত)</div>
          <div className="mt-2 text-2xl font-extrabold text-[#facc15] tabular-nums sm:text-3xl">
            {money(stats.deposits)}
          </div>
        </div>

        <div className="admin-card rounded-xl p-5">
          <div className="text-xs font-semibold text-[#b9a7c9]">ভিডিও বিক্রি (মোট আয়)</div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-400 tabular-nums sm:text-3xl">
            {money(stats.salesAmount)}
          </div>
        </div>

        <div className="admin-card rounded-xl p-5">
          <div className="text-xs font-semibold text-[#b9a7c9]">মোট বিক্রি সংখ্যা</div>
          <div className="mt-2 text-2xl font-extrabold text-rose-400 tabular-nums sm:text-3xl">
            {bn(stats.salesCount)} টি
          </div>
        </div>
      </div>

      {/* Compact Firestore Permission Helper when rules aren't published yet */}
      {error && isPermissionError && (
        <div className="rounded-xl border border-rose-500/40 bg-[#2a1423] p-4 text-sm text-[#f5effa]">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div className="min-w-0 flex-1 space-y-2.5">
              <div>
                <p className="font-bold text-rose-200">
                  ইউজার/ডিপোজিট/বিক্রির হিসাব দেখতে Firestore Rules পাবলিশ করুন
                </p>
                <p className="mt-0.5 text-xs text-[#ccb8db]">
                  ভিডিও, ছবি ও সেটিংস সরাসরি সার্ভার থেকে কাজ করছে। শুধু ইউজার ও লেনদেন ডাটার জন্য Firebase Console (<b>viral-bangladeshi-video</b>) থেকে Rules পাবলিশ করুন।
                </p>
              </div>

              {adminUid && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs">
                  <span className="text-[#b9a7c9]">আপনার UID:</span>
                  <code className="min-w-0 flex-1 truncate text-[#facc15]">{adminUid}</code>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyText(adminUid);
                      if (ok) toast('UID কপি হয়েছে');
                    }}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded bg-[#facc15] px-2 py-1 font-bold text-[#1a1306]"
                  >
                    <Copy className="h-3 w-3" /> কপি
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyText(firestoreRulesText);
                    if (ok) toast('Firestore Rules কপি হয়েছে');
                  }}
                  className="admin-btn inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold"
                >
                  <Copy className="h-3.5 w-3.5" /> Rules কপি করুন
                </button>
                <a
                  href="https://console.firebase.google.com/project/viral-bangladeshi-video/firestore/rules"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/12"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Firebase Rules খুলুন
                </a>
                <button
                  type="button"
                  onClick={() => setReloadTick((n) => n + 1)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/12"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> আবার চেষ্টা করুন
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {error && !isPermissionError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-4 text-sm text-rose-200">
          লোড হয়নি: {error}
        </div>
      )}
    </div>
  );
}
