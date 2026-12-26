import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { getAuthErrorMessage } from '../lib/utils';
import { Modal } from './Modal';
import { useToast } from './ToastProvider';

interface AuthModalProps {
  initialMode?: 'in' | 'up';
  onClose: () => void;
  onAuthSuccess?: (user: User) => void;
}

export function AuthModal({ initialMode = 'in', onClose, onAuthSuccess }: AuthModalProps) {
  const { toast } = useToast();
  const [mode, setMode] = useState<'in' | 'up'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const em = email.trim();
    if (!em || !password) {
      toast('ইমেইল ও পাসওয়ার্ড দিন');
      return;
    }
    setBusy(true);
    try {
      let signedUser: User;
      if (mode === 'up') {
        const cred = await createUserWithEmailAndPassword(auth, em, password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() });
        }
        signedUser = cred.user;
        toast('অ্যাকাউন্ট তৈরি হয়েছে');
      } else {
        const cred = await signInWithEmailAndPassword(auth, em, password);
        signedUser = cred.user;
        toast('লগইন সফল');
      }
      onClose();
      onAuthSuccess?.(signedUser);
    } catch (err) {
      toast(getAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      toast('লগইন সফল');
      onClose();
      onAuthSuccess?.(cred.user);
    } catch (err) {
      toast(getAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={mode === 'up' ? 'সাইন আপ' : 'লগইন'} onClose={onClose}>
      <div className="mb-3 flex gap-1.5 rounded-xl bg-[#f3f4f6] p-1">
        <button
          type="button"
          onClick={() => setMode('in')}
          className={`flex-1 cursor-pointer rounded-lg py-2 text-sm font-bold transition ${
            mode === 'in'
              ? 'brand-btn'
              : 'text-[#4b5563] hover:text-[#111827]'
          }`}
        >
          লগইন
        </button>
        <button
          type="button"
          onClick={() => setMode('up')}
          className={`flex-1 cursor-pointer rounded-lg py-2 text-sm font-bold transition ${
            mode === 'up'
              ? 'brand-btn'
              : 'text-[#4b5563] hover:text-[#111827]'
          }`}
        >
          সাইন আপ
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        {mode === 'up' && (
          <label className="block text-sm font-medium text-[#374151]">
            নাম
            <input
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#d1d5db] bg-[#f9fafb] px-3 py-2.5 text-[#111827] outline-none focus:border-[#dc2626] focus:bg-white"
            />
          </label>
        )}

        <label className="block text-sm font-medium text-[#374151]">
          ইমেইল
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#d1d5db] bg-[#f9fafb] px-3 py-2.5 text-[#111827] outline-none focus:border-[#dc2626] focus:bg-white"
          />
        </label>

        <label className="block text-sm font-medium text-[#374151]">
          পাসওয়ার্ড
          <input
            type="password"
            required
            autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#d1d5db] bg-[#f9fafb] px-3 py-2.5 text-[#111827] outline-none focus:border-[#dc2626] focus:bg-white"
          />
        </label>

        <button
          type="submit"
          disabled={busy}
          className="brand-btn mt-1 w-full cursor-pointer rounded-xl px-5 py-3 text-sm font-bold"
        >
          {busy ? 'অপেক্ষা করুন...' : mode === 'up' ? 'সাইন আপ করুন' : 'লগইন করুন'}
        </button>
      </form>

      <div className="my-3 flex items-center gap-3 text-xs text-[#6b7280]">
        <span className="h-px flex-1 bg-[#e5e7eb]" />
        <span>অথবা</span>
        <span className="h-px flex-1 bg-[#e5e7eb]" />
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={handleGoogle}
        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#d1d5db] bg-white px-5 py-2.5 text-sm font-semibold text-[#111827] transition hover:bg-[#f9fafb] disabled:opacity-50"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#EA4335"
            d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
          />
        </svg>
        Google দিয়ে চালিয়ে যান
      </button>
    </Modal>
  );
}
