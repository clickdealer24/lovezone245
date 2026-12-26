import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { MessageCircle, Send, X } from 'lucide-react';
import { db } from '../lib/firebase';
import type { ChatMessage, UserProfile } from '../types';
import { useToast } from './ToastProvider';

interface LiveChatWidgetProps {
  user: User | null;
  profile: UserProfile | null;
  onRequireAuth: () => void;
}

export function LiveChatWidget({ user, profile, onRequireAuth }: LiveChatWidgetProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) {
      setUnread(false);
      setOpen(false);
      setMessages([]);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'chats', user.uid),
      (snap) => {
        const hasUnread = snap.exists() && Boolean(snap.data().unreadUser) && !open;
        setUnread(hasUnread);
      },
      () => {}
    );
    return () => unsub();
  }, [user, open]);

  useEffect(() => {
    if (!user || !open) return;
    const chatRef = doc(db, 'chats', user.uid);
    setDoc(chatRef, { unreadUser: false }, { merge: true }).catch(() => {});

    const q = query(collection(db, 'chats', user.uid, 'msgs'), orderBy('at'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ChatMessage[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            from: data.from === 'admin' ? 'admin' : 'user',
            text: String(data.text || ''),
            at: data.at,
          };
        });
        setMessages(list);
        setDoc(chatRef, { unreadUser: false }, { merge: true }).catch(() => {});
      },
      () => {}
    );
    return () => unsub();
  }, [user, open]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open]);

  const handleToggle = () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setOpen((prev) => {
      const next = !prev;
      if (next) setUnread(false);
      return next;
    });
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    try {
      const chatRef = doc(db, 'chats', user.uid);
      await setDoc(
        chatRef,
        {
          name: user.displayName || profile?.name || '',
          email: user.email || '',
          last: text,
          lastAt: serverTimestamp(),
          unreadAdmin: true,
        },
        { merge: true }
      );
      await addDoc(collection(db, 'chats', user.uid, 'msgs'), {
        from: 'user',
        text,
        at: serverTimestamp(),
      });
    } catch {
      toast('পাঠানো যায়নি');
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleToggle}
        aria-label="লাইভ চ্যাট"
        className="brand-btn fixed bottom-5 right-4 z-50 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full shadow-[0_10px_28px_rgba(220,38,38,0.38)]"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        {unread && !open && (
          <span className="absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#111827] px-1 text-[11px] font-bold text-white">
            ১
          </span>
        )}
      </button>

      {open && user && (
        <div className="anim-pop fixed bottom-22 right-3 z-[95] flex h-[min(520px,calc(100svh-120px))] w-[min(370px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-[0_24px_60px_rgba(17,24,39,0.2)]">
          <div className="flex items-center justify-between bg-gradient-to-r from-[#dc2626] to-[#b91c1c] px-4 py-3 font-bold text-white">
            <span className="inline-flex items-center gap-2 text-sm">
              <MessageCircle className="h-4 w-4" /> লাইভ চ্যাট
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="চ্যাট বন্ধ করুন"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            ref={listRef}
            className="flex flex-1 flex-col gap-2 overflow-y-auto bg-[#f9fafb] p-3"
          >
            <div className="max-w-[82%] self-start rounded-2xl rounded-bl-sm border border-[#e5e7eb] bg-white px-3 py-2 text-sm text-[#111827] shadow-2xs">
              হ্যালো! কীভাবে সাহায্য করতে পারি?
            </div>
            {messages.map((m) => (
              <div
                key={m.id}
                className={`max-w-[82%] break-words rounded-2xl px-3 py-2 text-sm ${
                  m.from === 'user'
                    ? 'self-end rounded-br-sm bg-gradient-to-br from-[#ef4444] to-[#dc2626] font-medium text-white'
                    : 'self-start rounded-bl-sm border border-[#e5e7eb] bg-white text-[#111827] shadow-2xs'
                }`}
              >
                {m.text}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleSend}
            className="flex gap-2 border-t border-[#e5e7eb] bg-white p-2.5"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="মেসেজ লিখুন..."
              autoComplete="off"
              className="min-w-0 flex-1 rounded-xl border border-[#d1d5db] bg-[#f9fafb] px-3.5 py-2 text-sm text-[#111827] outline-none focus:border-[#dc2626] focus:bg-white"
            />
            <button
              type="submit"
              aria-label="পাঠান"
              className="brand-btn flex cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-sm font-bold"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
