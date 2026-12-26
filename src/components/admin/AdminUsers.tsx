import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  updateDoc,
} from 'firebase/firestore';
import { Pencil, Trash2 } from 'lucide-react';
import { db } from '../../lib/firebase';
import { money } from '../../lib/utils';
import type { UserProfile } from '../../types';
import { ConfirmModal, NumberPromptModal } from '../ConfirmModal';
import { Modal } from '../Modal';
import { useToast } from '../ToastProvider';

export function AdminUsers() {
  const { toast } = useToast();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [adjustTarget, setAdjustTarget] = useState<UserProfile | null>(null);

  const [editTarget, setEditTarget] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editBalance, setEditBalance] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);

  useEffect(() => {
    let active = true;
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(500));
    getDocs(q)
      .then((snap) => {
        if (!active) return;
        setUsers(
          snap.docs.map((d) => ({
            ...(d.data() as UserProfile),
            id: d.id,
          }))
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      `${u.email || ''} ${u.name || ''} ${u.id || ''}`.toLowerCase().includes(q)
    );
  }, [users, search]);

  const handleAdjustBalance = async (delta: number) => {
    const target = adjustTarget;
    setAdjustTarget(null);
    if (!target?.id) return;
    try {
      await updateDoc(doc(db, 'users', target.id), { balance: increment(delta) });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === target.id ? { ...u, balance: (Number(u.balance) || 0) + delta } : u
        )
      );
      toast('ব্যালেন্স আপডেট হয়েছে');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'আপডেট ব্যর্থ');
    }
  };

  const openEdit = (u: UserProfile) => {
    setEditTarget(u);
    setEditName(u.name || '');
    setEditEmail(u.email || '');
    setEditBalance(String(Number(u.balance) || 0));
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget?.id) return;
    const numericBalance = parseFloat(editBalance);
    if (!Number.isFinite(numericBalance) || numericBalance < 0) {
      toast('সঠিক ব্যালেন্স লিখুন (০ বা বেশি)');
      return;
    }
    setSaving(true);
    try {
      const nextName = editName.trim();
      const nextEmail = editEmail.trim();
      await updateDoc(doc(db, 'users', editTarget.id), {
        name: nextName,
        email: nextEmail,
        balance: numericBalance,
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === editTarget.id
            ? { ...u, name: nextName, email: nextEmail, balance: numericBalance }
            : u
        )
      );
      toast('ইউজার তথ্য আপডেট হয়েছে');
      setEditTarget(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'আপডেট ব্যর্থ');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target?.id) return;
    try {
      await deleteDoc(doc(db, 'users', target.id));
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      toast('ইউজার মুছে ফেলা হয়েছে');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'মুছতে ব্যর্থ');
    }
  };

  return (
    <div>
      <h2 className="mb-4 font-serif text-2xl font-extrabold text-white">ইউজার তালিকা</h2>
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="ইমেইল, নাম বা UID দিয়ে খুঁজুন..."
        className="admin-input mb-4 w-full rounded-xl px-4 py-2.5 text-sm outline-none"
      />

      {loading ? (
        <p className="text-sm text-[#b9a7c9]">লোড হচ্ছে...</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-[#b9a7c9]">কেউ নেই</p>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((u) => (
            <div
              key={u.id}
              className="admin-card flex flex-wrap items-center gap-3 rounded-xl p-3.5"
            >
              <div className="min-w-[180px] flex-1 text-sm">
                <div className="font-bold text-white">{u.name || u.email}</div>
                <div className="text-xs text-[#b9a7c9]">{u.email}</div>
                <div className="mt-0.5 font-mono text-[11px] text-[#a38eb8]">UID: {u.id}</div>
              </div>
              <b className="text-base text-[#facc15] tabular-nums">{money(u.balance)}</b>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(u)}
                  className="cursor-pointer rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/15"
                >
                  ± ব্যালেন্স
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(u)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/15"
                >
                  <Pencil className="h-3.5 w-3.5" /> এডিট
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(u)}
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

      {adjustTarget && (
        <NumberPromptModal
          theme="dark"
          title="ব্যালেন্স পরিবর্তন"
          message={`${adjustTarget.name || adjustTarget.email} — কত টাকা যোগ করবেন? (বিয়োগ করতে মাইনাস দিন, যেমন -50)`}
          placeholder="100 বা -50"
          confirmLabel="আপডেট করুন"
          onSubmit={handleAdjustBalance}
          onCancel={() => setAdjustTarget(null)}
        />
      )}

      {editTarget && (
        <Modal
          theme="dark"
          title="ইউজার এডিট"
          onClose={() => setEditTarget(null)}
        >
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <label className="block text-sm text-[#cbbbe0]">
              নাম
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none"
              />
            </label>
            <label className="block text-sm text-[#cbbbe0]">
              ইমেইল
              <input
                type="email"
                required
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none"
              />
            </label>
            <label className="block text-sm text-[#cbbbe0]">
              ব্যালেন্স (টাকা)
              <input
                type="number"
                min={0}
                step="any"
                required
                value={editBalance}
                onChange={(e) => setEditBalance(e.target.value)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none tabular-nums"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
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
          title="ইউজার ডিলিট"
          message={`"${deleteTarget.name || deleteTarget.email}" ইউজার প্রোফাইলটি স্থায়ীভাবে মুছে ফেলবেন?`}
          confirmLabel="মুছে ফেলুন"
          danger
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
