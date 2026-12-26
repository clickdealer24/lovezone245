import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { Send } from 'lucide-react';
import { db } from '../../lib/firebase';
import type { ChatMessage, ChatSummary } from '../../types';
import { useToast } from '../ToastProvider';

export function AdminChat() {
  const { toast } = useToast();
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [selected, setSelected] = useState<ChatSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reply, setReply] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = query(collection(db, 'chats'), orderBy('lastAt', 'desc'), limit(60));
    const unsub = onSnapshot(q, (snap) => {
      setChats(
        snap.docs.map((d) => ({
          ...(d.data() as Omit<ChatSummary, 'id'>),
          id: d.id,
        }))
      );
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!selected) {
      setMessages([]);
      return;
    }
    const uid = selected.id;
    setDoc(doc(db, 'chats', uid), { unreadAdmin: false }, { merge: true }).catch(() => {});

    const q = query(collection(db, 'chats', uid, 'msgs'), orderBy('at'));
    const unsub = onSnapshot(q, (snap) => {
      setMessages(
        snap.docs.map((d) => ({
          id: d.id,
          from: d.data().from === 'admin' ? 'admin' : 'user',
          text: String(d.data().text || ''),
          at: d.data().at,
        }))
      );
      setDoc(doc(db, 'chats', uid), { unreadAdmin: false }, { merge: true }).catch(() => {});
    });
    return () => unsub();
  }, [selected?.id]);

  useEffect(() => {
    if (boxRef.current) {
      boxRef.current.scrollTop = boxRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const text = reply.trim();
    if (!text) return;
    setReply('');
    try {
      await addDoc(collection(db, 'chats', selected.id, 'msgs'), {
        from: 'admin',
        text,
        at: serverTimestamp(),
      });
      await setDoc(
        doc(db, 'chats', selected.id),
        {
          last: `✓ ${text}`,
          lastAt: serverTimestamp(),
          unreadUser: true,
          unreadAdmin: false,
        },
        { merge: true }
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'পাঠানো যায়নি');
    }
  };

  return (
    <div>
      <h2 className="mb-4 font-serif text-2xl font-extrabold text-white">লাইভ চ্যাট</h2>

      <div className="grid gap-4 lg:grid-cols-[270px_1fr]">
        {/* Chat List */}
        <div className="flex max-h-[60vh] flex-col gap-1.5 overflow-y-auto pr-1">
          {chats.length === 0 ? (
            <p className="text-sm text-[#b9a7c9]">কোনো চ্যাট নেই</p>
          ) : (
            chats.map((c) => {
              const active = selected?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelected(c)}
                  className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                    active
                      ? 'admin-nav-active border-transparent text-white'
                      : 'admin-card hover:border-[#c084fc]/50'
                  }`}
                >
                  <div
                    className={`truncate text-sm font-bold ${
                      active ? 'text-white' : c.unreadAdmin ? 'text-rose-300' : 'text-white'
                    }`}
                  >
                    {c.unreadAdmin ? '● ' : ''}
                    {c.name || c.email || c.id}
                  </div>
                  <div className={`truncate text-xs ${active ? 'text-white/85' : 'text-[#b9a7c9]'}`}>
                    {(c.last || '').slice(0, 42)}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Thread */}
        <div className="flex flex-col">
          {!selected ? (
            <div className="admin-card flex h-[48vh] items-center justify-center rounded-2xl border-dashed text-sm text-[#b9a7c9]">
              বাম পাশ থেকে একজন বেছে নিন
            </div>
          ) : (
            <>
              <div className="mb-2 text-xs text-[#b9a7c9]">
                <b className="text-white">{selected.name || 'ইউজার'}</b> ·{' '}
                {selected.email || selected.id}
              </div>
              <div
                ref={boxRef}
                className="flex h-[50vh] flex-col gap-2 overflow-y-auto rounded-2xl border border-white/10 bg-black/30 p-3.5"
              >
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[82%] break-words rounded-2xl px-3.5 py-2 text-sm ${
                      m.from === 'admin'
                        ? 'admin-nav-active self-end rounded-br-sm font-medium text-white'
                        : 'self-start rounded-bl-sm border border-white/10 bg-[#271834] text-[#f5effa]'
                    }`}
                  >
                    {m.text}
                  </div>
                ))}
              </div>
              <form onSubmit={handleSend} className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="উত্তর লিখুন..."
                  autoComplete="off"
                  className="admin-input min-w-0 flex-1 rounded-xl px-3.5 py-2.5 text-sm outline-none"
                />
                <button
                  type="submit"
                  className="admin-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-bold"
                >
                  <Send className="h-4 w-4" /> পাঠান
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
