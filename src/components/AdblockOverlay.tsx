import { useEffect, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { adblockCheck } from '../lib/utils';
import type { SiteSettings } from '../types';
import { Modal } from './Modal';
import { useToast } from './ToastProvider';

export function AdblockOverlay({ settings }: { settings: SiteSettings }) {
  const { toast } = useToast();
  const [visible, setVisible] = useState(false);

  const adsEnabled = Boolean(settings.ads?.enabled);
  const ab = settings.adblock;
  const isBlocking = ab?.mode === 'block';
  const title = ab?.title || 'অ্যাড ব্লকার বন্ধ করুন';
  const text =
    ab?.text ||
    'এই সাইট ফ্রি রাখতে বিজ্ঞাপনের আয়ের উপর নির্ভর করে। অনুগ্রহ করে অ্যাড ব্লকার বা প্রাইভেট DNS বন্ধ করে পেজ রিফ্রেশ করুন।';

  useEffect(() => {
    if (!adsEnabled || !ab?.enabled) {
      setVisible(false);
      return;
    }
    try {
      if (!isBlocking && sessionStorage.getItem('ab_dis')) return;
    } catch {
      // ignore storage errors
    }
    let mounted = true;
    adblockCheck((blocked) => {
      if (mounted && blocked) setVisible(true);
    });
    return () => {
      mounted = false;
    };
  }, [adsEnabled, ab?.enabled, isBlocking]);

  if (!visible) return null;

  if (isBlocking) {
    return (
      <Modal title={title} onClose={() => {}} hideClose centerTitle>
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-[#dc2626]">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <p className="text-sm text-[#4b5563]">{text}</p>
          <button
            type="button"
            onClick={() => {
              adblockCheck((stillBlocked) => {
                if (stillBlocked) {
                  toast('এখনো অ্যাড ব্লকার চালু আছে');
                } else {
                  setVisible(false);
                }
              });
            }}
            className="brand-btn mt-2 w-full cursor-pointer rounded-xl px-5 py-3 text-sm font-bold"
          >
            বন্ধ করেছি, আবার চেক করুন
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <div className="anim-pop fixed bottom-20 left-3 right-3 z-[90] mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl border border-[#fecaca] bg-white px-4 py-3 shadow-[0_14px_38px_rgba(17,24,39,0.16)]">
      <div className="min-w-0">
        <div className="text-sm font-bold text-[#dc2626]">{title}</div>
        <div className="text-xs text-[#4b5563]">{text}</div>
      </div>
      <button
        type="button"
        aria-label="বন্ধ করুন"
        onClick={() => {
          setVisible(false);
          try {
            sessionStorage.setItem('ab_dis', '1');
          } catch {
            // ignore
          }
        }}
        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#f3f4f6] text-[#374151] hover:bg-[#e5e7eb]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
