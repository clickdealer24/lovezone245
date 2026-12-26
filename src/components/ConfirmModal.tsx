import { useState, type FormEvent } from 'react';
import { Modal } from './Modal';

interface ConfirmModalProps {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  theme?: 'light' | 'dark';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  title,
  message,
  confirmLabel = 'নিশ্চিত করুন',
  cancelLabel = 'বাতিল',
  danger = false,
  theme = 'light',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const isDark = theme === 'dark';
  return (
    <Modal title={title} onClose={onCancel} theme={theme}>
      <p className={`text-sm ${isDark ? 'text-[#c9b9da]' : 'text-[#4b5563]'}`}>{message}</p>
      <div className="mt-5 flex justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          className={`cursor-pointer rounded-lg border px-4 py-2 text-sm font-semibold transition ${
            isDark
              ? 'border-white/15 bg-white/5 text-[#f5effa] hover:bg-white/10'
              : 'border-[#d1d5db] bg-white text-[#374151] hover:bg-[#f9fafb]'
          }`}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`cursor-pointer rounded-lg px-5 py-2 text-sm font-bold text-white transition ${
            danger ? 'bg-[#dc2626] hover:bg-[#b91c1c]' : isDark ? 'admin-btn' : 'brand-btn'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

interface NumberPromptModalProps {
  title: string;
  message: string;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
  theme?: 'light' | 'dark';
  onSubmit: (value: number) => void;
  onCancel: () => void;
}

export function NumberPromptModal({
  title,
  message,
  placeholder = '0',
  defaultValue = '',
  confirmLabel = 'আপডেট করুন',
  theme = 'light',
  onSubmit,
  onCancel,
}: NumberPromptModalProps) {
  const [val, setVal] = useState(defaultValue);
  const isDark = theme === 'dark';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const num = parseFloat(val);
    if (!Number.isFinite(num) || num === 0) return;
    onSubmit(num);
  };

  return (
    <Modal title={title} onClose={onCancel} theme={theme}>
      <p className={`text-sm ${isDark ? 'text-[#c9b9da]' : 'text-[#4b5563]'}`}>{message}</p>
      <form onSubmit={handleSubmit} className="mt-3 space-y-4">
        <input
          type="number"
          step="any"
          autoFocus
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder={placeholder}
          className={`w-full rounded-lg border px-3.5 py-2.5 outline-none tabular-nums ${
            isDark
              ? 'border-white/15 bg-black/35 text-[#f5effa] focus:border-[#c084fc]'
              : 'border-[#d1d5db] bg-[#f9fafb] text-[#111827] focus:border-[#dc2626]'
          }`}
        />
        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className={`cursor-pointer rounded-lg border px-4 py-2 text-sm font-semibold transition ${
              isDark
                ? 'border-white/15 bg-white/5 text-[#f5effa] hover:bg-white/10'
                : 'border-[#d1d5db] bg-white text-[#374151] hover:bg-[#f9fafb]'
            }`}
          >
            বাতিল
          </button>
          <button
            type="submit"
            className={`cursor-pointer rounded-lg px-5 py-2 text-sm font-bold ${
              isDark ? 'admin-btn' : 'brand-btn'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
