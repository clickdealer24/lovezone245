import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { Pencil, Trash2 } from 'lucide-react';
import { db } from '../../lib/firebase';
import { fdate, money, STATUS_LABEL } from '../../lib/utils';
import type { DepositItem, TransactionStatus, WithdrawalItem } from '../../types';
import { ConfirmModal } from '../ConfirmModal';
import { Modal } from '../Modal';
import { useToast } from '../ToastProvider';

function StatusBadge({ status }: { status: string }) {
  const cls =
    status === 'pending'
      ? 'bg-amber-400/20 text-amber-300'
      : status === 'rejected'
      ? 'bg-rose-500/20 text-rose-300'
      : 'bg-emerald-500/20 text-emerald-300';
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${cls}`}>
      {STATUS_LABEL[status] || status}
    </span>
  );
}

export function AdminDeposits({ adminUser }: { adminUser: User }) {
  const { toast } = useToast();
  const [items, setItems] = useState<DepositItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [editItem, setEditItem] = useState<DepositItem | null>(null);
  const [editMethod, setEditMethod] = useState('');
  const [editTrx, setEditTrx] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editStatus, setEditStatus] = useState<TransactionStatus>('pending');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<DepositItem | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'deposits'), orderBy('at', 'desc'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setItems(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<DepositItem, 'id'>),
            id: d.id,
          }))
        );
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, []);

  const handleAction = async (item: DepositItem, approve: boolean) => {
    const ref = doc(db, 'deposits', item.id);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists() || snap.data().status !== 'pending') {
          throw new Error('আগেই প্রসেস হয়েছে');
        }
        tx.update(ref, {
          status: approve ? 'approved' : 'rejected',
          by: adminUser.email || adminUser.uid,
        });
        if (approve) {
          tx.update(doc(db, 'users', item.uid), {
            balance: increment(Number(item.amount) || 0),
          });
        }
        tx.set(doc(collection(db, 'notifications')), {
          to: item.uid,
          title: approve ? 'ডিপোজিট সফল' : 'ডিপোজিট বাতিল',
          body: approve
            ? `${money(item.amount)} আপনার ব্যালেন্সে যোগ হয়েছে।`
            : `Transaction ID যাচাই করা যায়নি (${item.trx})।`,
          at: serverTimestamp(),
        });
      });
      toast('হয়েছে');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'সমস্যা হয়েছে');
    }
  };

  const openEdit = (item: DepositItem) => {
    setEditItem(item);
    setEditMethod(item.method || '');
    setEditTrx(item.trx || '');
    setEditAmount(String(item.amount ?? ''));
    setEditStatus(item.status || 'pending');
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    const numericAmount = parseFloat(editAmount);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      toast('সঠিক টাকার পরিমাণ দিন');
      return;
    }
    setSaving(true);
    try {
      await updateDoc(doc(db, 'deposits', editItem.id), {
        method: editMethod.trim() || editItem.method,
        trx: editTrx.trim(),
        amount: numericAmount,
        status: editStatus,
        by: adminUser.email || adminUser.uid,
      });
      toast('ডিপোজিট আপডেট হয়েছে');
      setEditItem(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'আপডেট ব্যর্থ');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    try {
      await deleteDoc(doc(db, 'deposits', id));
      toast('ডিপোজিট মুছে ফেলা হয়েছে');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'মুছতে ব্যর্থ');
    }
  };

  return (
    <div>
      <h2 className="mb-4 font-serif text-2xl font-extrabold text-white">
        ডিপোজিট রিকোয়েস্ট
      </h2>
      {loading ? (
        <p className="text-sm text-[#b9a7c9]">লোড হচ্ছে...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-[#b9a7c9]">কিছু নেই</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((x) => (
            <div
              key={x.id}
              className="admin-card flex flex-wrap items-center gap-3 rounded-xl p-3.5"
            >
              <div className="min-w-[180px] flex-1 text-sm">
                <div className="font-bold text-white tabular-nums">
                  {money(x.amount)} · {x.method}
                </div>
                <div className="text-xs text-[#b9a7c9]">
                  TrxID: <b className="text-[#facc15]">{x.trx}</b>
                </div>
                <div className="text-xs text-[#b9a7c9] tabular-nums">
                  {x.email} · {fdate(x.at)}
                </div>
              </div>
              <StatusBadge status={x.status} />
              <div className="flex flex-wrap items-center gap-1.5">
                {x.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAction(x, true)}
                      className="cursor-pointer rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-bold text-white hover:brightness-110"
                    >
                      অনুমোদন
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAction(x, false)}
                      className="cursor-pointer rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:brightness-110"
                    >
                      বাতিল
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => openEdit(x)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/15"
                >
                  <Pencil className="h-3.5 w-3.5" /> এডিট
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(x)}
                  aria-label="ডিলিট"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#e14141] px-2.5 py-1.5 text-xs font-bold text-white hover:brightness-110"
                >
                  <Trash2 className="h-3.5 w-3.5" /> ডিলিট
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editItem && (
        <Modal
          theme="dark"
          title="ডিপোজিট এডিট"
          onClose={() => setEditItem(null)}
        >
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <label className="block text-sm text-[#cbbbe0]">
              পেমেন্ট মেথড
              <input
                type="text"
                required
                value={editMethod}
                onChange={(e) => setEditMethod(e.target.value)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none"
              />
            </label>
            <label className="block text-sm text-[#cbbbe0]">
              Transaction ID
              <input
                type="text"
                required
                value={editTrx}
                onChange={(e) => setEditTrx(e.target.value)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none"
              />
            </label>
            <label className="block text-sm text-[#cbbbe0]">
              টাকার পরিমাণ
              <input
                type="number"
                min={0}
                step="any"
                required
                value={editAmount}
                onChange={(e) => setEditAmount(e.target.value)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none tabular-nums"
              />
            </label>
            <label className="block text-sm text-[#cbbbe0]">
              স্ট্যাটাস
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as TransactionStatus)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none"
              >
                <option value="pending" className="bg-[#241630]">অপেক্ষমাণ (Pending)</option>
                <option value="approved" className="bg-[#241630]">অনুমোদিত (Approved)</option>
                <option value="rejected" className="bg-[#241630]">বাতিল (Rejected)</option>
              </select>
            </label>
            <p className="text-[11px] text-[#b9a7c9]">
              নোট: শুধু রেকর্ড এডিট হবে; ইউজারের ব্যালেন্স বদলাতে চাইলে ইউজার তালিকা থেকে এডিট করুন।
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="cursor-pointer rounded-xl border border-white/15 bg-white/6 px-4 py-2 text-sm text-white hover:bg-white/12"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={saving}
                className="admin-btn cursor-pointer rounded-xl px-5 py-2 text-sm font-bold disabled:opacity-60"
              >
                {saving ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmModal
          theme="dark"
          title="ডিপোজিট ডিলিট"
          message={`${money(deleteTarget.amount)} (${deleteTarget.trx}) ডিপোজিট রেকর্ডটি স্থায়ীভাবে মুছে ফেলবেন?`}
          confirmLabel="মুছে ফেলুন"
          danger
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

export function AdminWithdrawals({ adminUser }: { adminUser: User }) {
  const { toast } = useToast();
  const [items, setItems] = useState<WithdrawalItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [editItem, setEditItem] = useState<WithdrawalItem | null>(null);
  const [editMethod, setEditMethod] = useState('');
  const [editNumber, setEditNumber] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editStatus, setEditStatus] = useState<TransactionStatus>('pending');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<WithdrawalItem | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'withdrawals'), orderBy('at', 'desc'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setItems(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<WithdrawalItem, 'id'>),
            id: d.id,
          }))
        );
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, []);

  const handleAction = async (item: WithdrawalItem, paid: boolean) => {
    const ref = doc(db, 'withdrawals', item.id);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists() || snap.data().status !== 'pending') {
          throw new Error('আগেই প্রসেস হয়েছে');
        }
        tx.update(ref, {
          status: paid ? 'paid' : 'rejected',
          by: adminUser.email || adminUser.uid,
        });
        if (!paid) {
          tx.update(doc(db, 'users', item.uid), {
            balance: increment(Number(item.amount) || 0),
          });
        }
        tx.set(doc(collection(db, 'notifications')), {
          to: item.uid,
          title: paid ? 'উইথড্র সম্পন্ন' : 'উইথড্র বাতিল',
          body: paid
            ? `${money(item.amount)} আপনার ${item.method} নম্বরে পাঠানো হয়েছে।`
            : `${money(item.amount)} আপনার ব্যালেন্সে ফেরত দেওয়া হয়েছে।`,
          at: serverTimestamp(),
        });
      });
      toast('হয়েছে');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'সমস্যা হয়েছে');
    }
  };

  const openEdit = (item: WithdrawalItem) => {
    setEditItem(item);
    setEditMethod(item.method || '');
    setEditNumber(item.number || '');
    setEditAmount(String(item.amount ?? ''));
    setEditStatus(item.status || 'pending');
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    const numericAmount = parseFloat(editAmount);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      toast('সঠিক টাকার পরিমাণ দিন');
      return;
    }
    setSaving(true);
    try {
      await updateDoc(doc(db, 'withdrawals', editItem.id), {
        method: editMethod.trim() || editItem.method,
        number: editNumber.trim(),
        amount: numericAmount,
        status: editStatus,
        by: adminUser.email || adminUser.uid,
      });
      toast('উইথড্র আপডেট হয়েছে');
      setEditItem(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'আপডেট ব্যর্থ');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    try {
      await deleteDoc(doc(db, 'withdrawals', id));
      toast('উইথড্র মুছে ফেলা হয়েছে');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'মুছতে ব্যর্থ');
    }
  };

  return (
    <div>
      <h2 className="mb-3 font-serif text-2xl font-extrabold text-white">
        উইথড্র রিকোয়েস্ট
      </h2>
      <div className="mb-4 rounded-xl border border-dashed border-white/15 bg-white/5 px-4 py-2.5 text-xs text-[#ccb8db]">
        রিকোয়েস্টের সময়ই ইউজারের ব্যালেন্স থেকে টাকা কাটা হয়েছে। টাকা পাঠিয়ে &quot;পাঠানো হয়েছে&quot; চাপুন। বাতিল করলে টাকা ফেরত যাবে।
      </div>

      {loading ? (
        <p className="text-sm text-[#b9a7c9]">লোড হচ্ছে...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-[#b9a7c9]">কিছু নেই</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((x) => (
            <div
              key={x.id}
              className="admin-card flex flex-wrap items-center gap-3 rounded-xl p-3.5"
            >
              <div className="min-w-[180px] flex-1 text-sm">
                <div className="font-bold text-white tabular-nums">
                  {money(x.amount)} · {x.method}
                </div>
                <div className="text-xs text-[#b9a7c9] tabular-nums">
                  নম্বর: <b className="text-[#facc15]">{x.number}</b>
                </div>
                <div className="text-xs text-[#b9a7c9] tabular-nums">
                  {x.email} · {fdate(x.at)}
                </div>
              </div>
              <StatusBadge status={x.status} />
              <div className="flex flex-wrap items-center gap-1.5">
                {x.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAction(x, true)}
                      className="cursor-pointer rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-bold text-white hover:brightness-110"
                    >
                      পাঠানো হয়েছে
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAction(x, false)}
                      className="cursor-pointer rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:brightness-110"
                    >
                      বাতিল (ফেরত)
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => openEdit(x)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/15"
                >
                  <Pencil className="h-3.5 w-3.5" /> এডিট
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(x)}
                  aria-label="ডিলিট"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#e14141] px-2.5 py-1.5 text-xs font-bold text-white hover:brightness-110"
                >
                  <Trash2 className="h-3.5 w-3.5" /> ডিলিট
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editItem && (
        <Modal
          theme="dark"
          title="উইথড্র এডিট"
          onClose={() => setEditItem(null)}
        >
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <label className="block text-sm text-[#cbbbe0]">
              পেমেন্ট মেথড
              <input
                type="text"
                required
                value={editMethod}
                onChange={(e) => setEditMethod(e.target.value)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none"
              />
            </label>
            <label className="block text-sm text-[#cbbbe0]">
              নম্বর
              <input
                type="text"
                required
                value={editNumber}
                onChange={(e) => setEditNumber(e.target.value)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none tabular-nums"
              />
            </label>
            <label className="block text-sm text-[#cbbbe0]">
              টাকার পরিমাণ
              <input
                type="number"
                min={0}
                step="any"
                required
                value={editAmount}
                onChange={(e) => setEditAmount(e.target.value)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none tabular-nums"
              />
            </label>
            <label className="block text-sm text-[#cbbbe0]">
              স্ট্যাটাস
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as TransactionStatus)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none"
              >
                <option value="pending" className="bg-[#241630]">অপেক্ষমাণ (Pending)</option>
                <option value="paid" className="bg-[#241630]">পরিশোধিত (Paid)</option>
                <option value="rejected" className="bg-[#241630]">বাতিল (Rejected)</option>
              </select>
            </label>
            <p className="text-[11px] text-[#b9a7c9]">
              নোট: শুধু রেকর্ড এডিট হবে; ইউজারের ব্যালেন্স বদলাতে চাইলে ইউজার তালিকা থেকে এডিট করুন।
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="cursor-pointer rounded-xl border border-white/15 bg-white/6 px-4 py-2 text-sm text-white hover:bg-white/12"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={saving}
                className="admin-btn cursor-pointer rounded-xl px-5 py-2 text-sm font-bold disabled:opacity-60"
              >
                {saving ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmModal
          theme="dark"
          title="উইথড্র ডিলিট"
          message={`${money(deleteTarget.amount)} (${deleteTarget.number}) উইথড্র রেকর্ডটি স্থায়ীভাবে মুছে ফেলবেন?`}
          confirmLabel="মুছে ফেলুন"
          danger
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
