import { useEffect, useState, type FormEvent } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { Trash2 } from 'lucide-react';
import { db } from '../../lib/firebase';
import { fdate } from '../../lib/utils';
import type { NotificationItem } from '../../types';
import { useToast } from '../ToastProvider';

export function AdminNotify() {
  const { toast } = useToast();
  const [target, setTarget] = useState<'all' | 'uid'>('all');
  const [uid, setUid] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [list, setList] = useState<NotificationItem[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'notifications'), orderBy('at', 'desc'), limit(30));
    const unsub = onSnapshot(q, (snap) => {
      setList(
        snap.docs.map((d) => ({
          ...(d.data() as Omit<NotificationItem, 'id'>),
          id: d.id,
        }))
      );
    });
    return () => unsub();
  }, []);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const to = target === 'all' ? 'all' : uid.trim();
    if (!to) {
      toast('UID দিন');
      return;
    }
    setSending(true);
    try {
      await addDoc(collection(db, 'notifications'), {
        to,
        title: title.trim(),
        body: body.trim(),
        at: serverTimestamp(),
      });
      toast('পাঠানো হয়েছে');
      setTitle('');
      setBody('');
      setUid('');
      setTarget('all');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'পাঠানো যায়নি');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'notifications', id));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'মুছতে ব্যর্থ');
    }
  };

  return (
    <div>
      <h2 className="mb-4 font-serif text-2xl font-extrabold text-white">
        নোটিফিকেশন বোর্ড
      </h2>

      <div className="admin-card mb-5 rounded-2xl p-4 sm:p-5">
        <form onSubmit={handleSend} className="space-y-3">
          <label className="block text-sm text-[#cbbbe0]">
            কাকে
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value as 'all' | 'uid')}
              className="admin-input mt-1 w-full rounded-xl px-3 py-2.5 outline-none"
            >
              <option value="all" className="bg-[#241630]">
                সবাইকে
              </option>
              <option value="uid" className="bg-[#241630]">
                নির্দিষ্ট ইউজার (UID)
              </option>
            </select>
          </label>

          {target === 'uid' && (
            <label className="block text-sm text-[#cbbbe0]">
              ইউজারের UID
              <input
                type="text"
                required
                value={uid}
                onChange={(e) => setUid(e.target.value)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2.5 outline-none"
              />
            </label>
          )}

          <label className="block text-sm text-[#cbbbe0]">
            টাইটেল
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="admin-input mt-1 w-full rounded-xl px-3 py-2.5 outline-none"
            />
          </label>

          <label className="block text-sm text-[#cbbbe0]">
            মেসেজ
            <textarea
              required
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="admin-input mt-1 w-full rounded-xl px-3 py-2.5 outline-none"
            />
          </label>

          <button
            type="submit"
            disabled={sending}
            className="admin-btn cursor-pointer rounded-xl px-6 py-2.5 text-sm font-bold"
          >
            {sending ? 'পাঠানো হচ্ছে...' : 'পাঠান'}
          </button>
        </form>
      </div>

      <h3 className="mb-2.5 text-base font-bold text-[#facc15]">সাম্প্রতিক</h3>
      {list.length === 0 ? (
        <p className="text-sm text-[#b9a7c9]">কিছু নেই</p>
      ) : (
        <div className="space-y-2.5">
          {list.map((n) => (
            <div
              key={n.id}
              className="admin-card flex flex-wrap items-center gap-3 rounded-xl p-3.5"
            >
              <div className="min-w-[180px] flex-1 text-sm">
                <div className="font-bold text-white">{n.title}</div>
                <div className="text-xs text-[#cbbbe0]">{n.body}</div>
                <div className="mt-0.5 text-[11px] text-[#b9a7c9] tabular-nums">
                  প্রাপক: {n.to === 'all' ? 'সবাই' : n.to} · {fdate(n.at)}
                </div>
              </div>
              <button
                type="button"
                aria-label="মুছুন"
                onClick={() => handleDelete(n.id)}
                className="cursor-pointer rounded-lg bg-[#e14141] px-2.5 py-1.5 text-white hover:brightness-110"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
