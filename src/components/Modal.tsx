import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  title: string;
  onClose: () => void;
  big?: boolean;
  children: ReactNode;
  hideClose?: boolean;
  centerTitle?: boolean;
  theme?: 'light' | 'dark';
}

export function Modal({
  title,
  onClose,
  big = false,
  children,
  hideClose = false,
  centerTitle = false,
  theme = 'light',
}: ModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !hideClose) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, hideClose]);

  const isDark = theme === 'dark';

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[100] flex overflow-y-auto overscroll-contain bg-black/60 p-3.5 backdrop-blur-xs"
      onClick={(e) => {
        if (!hideClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`anim-pop relative m-auto w-full rounded-2xl p-5 shadow-[0_24px_60px_rgba(0,0,0,0.28)] sm:p-6 ${
          big ? 'max-w-[560px]' : 'max-w-[440px]'
        } ${
          isDark
            ? 'border border-white/12 bg-[#251731] text-[#f5effa]'
            : 'border border-[#e5e7eb] bg-white text-[#111827]'
        }`}
      >
        {!hideClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className={`absolute right-3 top-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition ${
              isDark
                ? 'bg-white/10 text-[#f5effa] hover:bg-white/20'
                : 'bg-[#f3f4f6] text-[#374151] hover:bg-[#e5e7eb]'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <h3
          className={`text-xl font-extrabold ${
            isDark ? 'text-[#f5effa]' : 'text-[#111827]'
          } ${centerTitle ? 'text-center' : 'pr-10'}`}
        >
          {title}
        </h3>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}
