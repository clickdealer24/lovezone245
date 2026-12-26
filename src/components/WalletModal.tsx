import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { Copy, LogOut } from 'lucide-react';
import { auth, db } from '../lib/firebase';
import { copyText, fdate, money, STATUS_LABEL } from '../lib/utils';
import type { SiteSettings, UserProfile } from '../types';
import { Modal } from './Modal';
import { useToast } from './ToastProvider';

interface WalletModalProps {
  user: User;
  profile: UserProfile | null;
  settings: SiteSettings;
  initialTab?: 'dep' | 'wd' | 'his';
  onClose: () => void;
}

interface HistoryRow {
  id: string;
  at?: Timestamp | null;
  label: string;
  status: string;
}

export function WalletModal({
  user,
  profile,
  settings,
  initialTab = 'dep',
  onClose,
}: WalletModalProps) {
  const { toast } = useToast();
  const [tab, setTab] = useState<'dep' | 'wd' | 'his'>(initialTab);
  const payment = settings.payment || {};
  const minD = Number(payment.minDeposit) || 10;
  const minW = Number(payment.minWithdraw) || 50;
  const balance = Number(profile?.balance) || 0;

  // Deposit form state
  const [depMethod, setDepMethod] = useState('bKash');
  const [depAmount, setDepAmount] = useState('');
  const [depTrx, setDepTrx] = useState('');
  const [depBusy, setDepBusy] = useState(false);

  // Withdraw form state
  const [wdMethod, setWdMethod] = useState('bKash');
  const [wdNumber, setWdNumber] = useState('');
  const [wdAmount, setWdAmount] = useState('');
  const [wdBusy, setWdBusy] = useState(false);

  // History state
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [hisLoading, setHisLoading] = useState(false);
  const [hisError, setHisError] = useState(false);

  useEffect(() => {
    if (tab !== 'his') return;
    let cancelled = false;
    setHisLoading(true);
    setHisError(false);

    Promise.all([
      getDocs(query(collection(db, 'deposits'), where('uid', '==', user.uid))),
      getDocs(query(collection(db, 'withdrawals'), where('uid', '==', user.uid))),
      getDocs(query(collection(db, 'purchases'), where('uid', '==', user.uid))),
    ])
      .then(([deps, wds, purs]) => {
        if (cancelled) return;
        const merged: HistoryRow[] = [];
        deps.forEach((d) => {
          const x = d.data();
          merged.push({
            id: `d_${d.id}`,
            at: x.at,
            label: `ডিপোজিট ${money(x.amount)} (${x.method})`,
            status: x.status,
          });
        });
        wds.forEach((d) => {
          const x = d.data();
          merged.push({
            id: `w_${d.id}`,
            at: x.at,
            label: `উইথড্র ${money(x.amount)} (${x.method})`,
            status: x.status,
          });
        });
        purs.forEach((d) => {
          const x = d.data();
          merged.push({
            id: `p_${d.id}`,
            at: x.at,
            label: `${x.title || 'ভিডিও'} — ${money(x.price)}`,
            status: 'bought',
          });
        });
        merged.sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0));
        setRows(merged.slice(0, 40));
      })
      .catch(() => {
        if (!cancelled) setHisError(true);
      })
      .finally(() => {
        if (!cancelled) setHisLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tab, user.uid]);

  const handleCopy = async (txt: string) => {
    const ok = await copyText(txt);
    if (ok) toast('কপি হয়েছে');
  };

  const handleDeposit = async (e: FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(depAmount);
    const trx = depTrx.trim();
    if (!(amount >= minD)) {
      toast(`ন্যূনতম ${money(minD)}`);
      return;
    }
    if (!trx) {
      toast('Transaction ID দিন');
      return;
    }
    setDepBusy(true);
    try {
      await addDoc(collection(db, 'deposits'), {
        uid: user.uid,
        email: user.email || '',
        method: depMethod,
        trx,
        amount,
        status: 'pending',
        at: serverTimestamp(),
      });
      toast('রিকোয়েস্ট গেছে — অ্যাডমিন যাচাই করবেন');
      setDepAmount('');
      setDepTrx('');
      setTab('his');
    } catch {
      toast('পাঠানো যায়নি');
    } finally {
      setDepBusy(false);
    }
  };

  const handleWithdraw = async (e: FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(wdAmount);
    const cleanNum = wdNumber.replace(/\D/g, '');
    if (!(amount >= minW)) {
      toast(`ন্যূনতম ${money(minW)}`);
      return;
    }
    if (amount > balance) {
      toast('ব্যালেন্স কম');
      return;
    }
    if (!/^\d{11}$/.test(cleanNum)) {
      toast('সঠিক ১১ সংখ্যার নম্বর দিন');
      return;
    }
    setWdBusy(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.uid), { balance: increment(-amount) });
      batch.set(doc(collection(db, 'withdrawals')), {
        uid: user.uid,
        email: user.email || '',
        method: wdMethod,
        number: wdNumber.trim(),
        amount,
        status: 'pending',
        at: serverTimestamp(),
      });
      await batch.commit();
      toast('উইথড্র রিকোয়েস্ট গেছে');
      setWdAmount('');
      setWdNumber('');
      setTab('his');
    } catch {
      toast('পাঠানো যায়নি');
    } finally {
      setWdBusy(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    onClose();
  };

  const statusTone = (st: string) => {
    if (st === 'pending') return 'bg-amber-100 text-amber-800';
    if (st === 'rejected') return 'bg-rose-100 text-rose-700';
    return 'bg-emerald-100 text-emerald-700';
  };

  return (
    <Modal title="আমার ওয়ালেট" onClose={onClose} big>
      <div className="mb-3 rounded-2xl bg-gradient-to-br from-[#dc2626] to-[#991b1b] p-4 text-center text-white shadow-sm">
        <div className="text-xs text-white/80">বর্তমান ব্যালেন্স</div>
        <div className="mt-1 text-3xl font-extrabold tabular-nums">
          {money(balance)}
        </div>
        {user.email && (
          <div className="mt-1 truncate text-xs text-white/80">{user.email}</div>
        )}
      </div>

      <div className="mb-4 flex gap-1.5 rounded-xl bg-[#f3f4f6] p-1">
        {(
          [
            ['dep', 'ডিপোজিট'],
            ['wd', 'উইথড্র'],
            ['his', 'হিস্ট্রি'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`flex-1 cursor-pointer rounded-lg py-2 text-sm font-bold transition ${
              tab === k
                ? 'brand-btn'
                : 'text-[#4b5563] hover:text-[#111827]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'dep' && (
        <div className="space-y-3">
          <p className="text-xs text-[#6b7280]">
            নিচের নম্বরে Send Money করে Transaction ID দিন। অ্যাডমিন যাচাই করলে ব্যালেন্সে টাকা যোগ হবে।
          </p>

          {payment.bkash && (
            <div className="flex items-center gap-2 rounded-xl border border-dashed border-[#fca5a5] bg-[#fef2f2] px-3 py-2.5">
              <b className="text-sm text-[#dc2626]">bKash</b>
              <span className="flex-1 font-bold text-[#111827] tabular-nums">{payment.bkash}</span>
              <button
                type="button"
                onClick={() => handleCopy(payment.bkash!)}
                className="brand-btn inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold"
              >
                <Copy className="h-3.5 w-3.5" /> কপি
              </button>
            </div>
          )}

          {payment.nagad && (
            <div className="flex items-center gap-2 rounded-xl border border-dashed border-[#fdba74] bg-[#fff7ed] px-3 py-2.5">
              <b className="text-sm text-[#ea580c]">Nagad</b>
              <span className="flex-1 font-bold text-[#111827] tabular-nums">{payment.nagad}</span>
              <button
                type="button"
                onClick={() => handleCopy(payment.nagad!)}
                className="orange-btn inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold"
              >
                <Copy className="h-3.5 w-3.5" /> কপি
              </button>
            </div>
          )}

          <form onSubmit={handleDeposit} className="space-y-3 pt-1">
            <label className="block text-sm font-medium text-[#374151]">
              মাধ্যম
              <select
                value={depMethod}
                onChange={(e) => setDepMethod(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#d1d5db] bg-[#f9fafb] px-3 py-2.5 text-[#111827] outline-none focus:border-[#dc2626] focus:bg-white"
              >
                <option value="bKash">bKash</option>
                <option value="Nagad">Nagad</option>
              </select>
            </label>

            <label className="block text-sm font-medium text-[#374151]">
              টাকার পরিমাণ (ন্যূনতম {money(minD)})
              <input
                type="number"
                inputMode="decimal"
                step="any"
                required
                value={depAmount}
                onChange={(e) => setDepAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#d1d5db] bg-[#f9fafb] px-3 py-2.5 text-[#111827] outline-none focus:border-[#dc2626] focus:bg-white tabular-nums"
              />
            </label>

            <label className="block text-sm font-medium text-[#374151]">
              Transaction ID
              <input
                type="text"
                autoComplete="off"
                required
                value={depTrx}
                onChange={(e) => setDepTrx(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#d1d5db] bg-[#f9fafb] px-3 py-2.5 text-[#111827] outline-none focus:border-[#dc2626] focus:bg-white"
              />
            </label>

            <button
              type="submit"
              disabled={depBusy}
              className="brand-btn w-full cursor-pointer rounded-xl px-5 py-3 text-sm font-bold"
            >
              {depBusy ? 'পাঠানো হচ্ছে...' : 'ডিপোজিট রিকোয়েস্ট পাঠান'}
            </button>
          </form>
        </div>
      )}

      {tab === 'wd' && (
        <form onSubmit={handleWithdraw} className="space-y-3">
          <p className="text-xs text-[#6b7280]">
            রিকোয়েস্ট দিলে টাকা ব্যালেন্স থেকে কেটে নেওয়া হবে, অ্যাডমিন পাঠিয়ে দেবেন। বাতিল হলে ফেরত পাবেন।
          </p>

          <label className="block text-sm font-medium text-[#374151]">
            মাধ্যম
            <select
              value={wdMethod}
              onChange={(e) => setWdMethod(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#d1d5db] bg-[#f9fafb] px-3 py-2.5 text-[#111827] outline-none focus:border-[#dc2626] focus:bg-white"
            >
              <option value="bKash">bKash</option>
              <option value="Nagad">Nagad</option>
            </select>
          </label>

          <label className="block text-sm font-medium text-[#374151]">
            আপনার নম্বর
            <input
              type="tel"
              inputMode="tel"
              placeholder="01XXXXXXXXX"
              required
              value={wdNumber}
              onChange={(e) => setWdNumber(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#d1d5db] bg-[#f9fafb] px-3 py-2.5 text-[#111827] outline-none focus:border-[#dc2626] focus:bg-white tabular-nums"
            />
          </label>

          <label className="block text-sm font-medium text-[#374151]">
            টাকার পরিমাণ (ন্যূনতম {money(minW)})
            <input
              type="number"
              inputMode="decimal"
              step="any"
              required
              value={wdAmount}
              onChange={(e) => setWdAmount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#d1d5db] bg-[#f9fafb] px-3 py-2.5 text-[#111827] outline-none focus:border-[#dc2626] focus:bg-white tabular-nums"
            />
          </label>

          <button
            type="submit"
            disabled={wdBusy}
            className="brand-btn w-full cursor-pointer rounded-xl px-5 py-3 text-sm font-bold"
          >
            {wdBusy ? 'পাঠানো হচ্ছে...' : 'উইথড্র রিকোয়েস্ট পাঠান'}
          </button>
        </form>
      )}

      {tab === 'his' && (
        <div className="max-h-[45vh] space-y-2 overflow-y-auto pr-1">
          {hisLoading ? (
            <p className="py-6 text-center text-sm text-[#6b7280]">লোড হচ্ছে...</p>
          ) : hisError ? (
            <p className="py-6 text-center text-sm text-rose-600">হিস্ট্রি লোড হয়নি</p>
          ) : rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#6b7280]">কোনো লেনদেন নেই</p>
          ) : (
            rows.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-[#eceef2] bg-[#f9fafb] px-3.5 py-2.5 text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#111827] tabular-nums">{r.label}</span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${statusTone(
                      r.status
                    )}`}
                  >
                    {STATUS_LABEL[r.status] || r.status}
                  </span>
                </div>
                <div className="mt-0.5 text-xs text-[#6b7280] tabular-nums">
                  {fdate(r.at)}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <button
        type="button"
        onClick={handleLogout}
        className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#d1d5db] bg-white px-4 py-2.5 text-sm font-semibold text-[#374151] transition hover:border-[#dc2626] hover:text-[#dc2626]"
      >
        <LogOut className="h-4 w-4" /> লগআউট
      </button>
    </Modal>
  );
}
