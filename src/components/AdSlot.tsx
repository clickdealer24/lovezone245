import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { SiteAdsSettings } from '../types';

function mountAdHtml(container: HTMLElement, rawHtml: string) {
  container.innerHTML = rawHtml;
  const scripts = Array.from(container.querySelectorAll('script'));
  scripts.forEach((oldScript) => {
    const newScript = document.createElement('script');
    Array.from(oldScript.attributes).forEach((attr) => {
      newScript.setAttribute(attr.name, attr.value);
    });
    newScript.text = oldScript.text;
    oldScript.parentNode?.replaceChild(newScript, oldScript);
  });
}

interface AdSlotProps {
  ads?: SiteAdsSettings;
  isAdmin?: boolean;
  position: Exclude<keyof SiteAdsSettings, 'enabled' | 'feedEvery' | 'preplaySeconds' | 'global'>;
  className?: string;
}

export function AdSlot({ ads, isAdmin = false, position, className = '' }: AdSlotProps) {
  const ref = useRef<HTMLDivElement>(null);
  const enabled = ads?.enabled !== false && !isAdmin;
  const code = enabled ? ads?.[position] : '';

  useEffect(() => {
    const el = ref.current;
    if (!el || !code) return;
    mountAdHtml(el, code);
    return () => {
      el.innerHTML = '';
    };
  }, [code]);

  if (!enabled || !code) return null;

  return (
    <div className={`my-3.5 max-w-full overflow-hidden text-center ${className}`}>
      <div className="mb-1 text-[11px] text-[#6b7280]">বিজ্ঞাপন</div>
      <div ref={ref} className="inline-block max-w-full overflow-hidden" />
    </div>
  );
}

export function StickyAd({ ads, isAdmin = false }: { ads?: SiteAdsSettings; isAdmin?: boolean }) {
  const [closed, setClosed] = useState(false);
  const enabled = ads?.enabled !== false && !isAdmin;
  const code = enabled ? ads?.sticky : '';

  if (closed || !code) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 max-h-[110px] overflow-hidden border-t border-[#e5e7eb] bg-white/95 px-2 py-1 shadow-[0_-6px_20px_rgba(17,24,39,0.08)] backdrop-blur-md">
      <button
        type="button"
        onClick={() => setClosed(true)}
        aria-label="বিজ্ঞাপন বন্ধ করুন"
        className="absolute right-2 top-1.5 z-10 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#111827]/80 text-white transition hover:bg-[#111827]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      <AdSlot ads={ads} isAdmin={isAdmin} position="sticky" className="!my-0" />
    </div>
  );
}

export function useGlobalAd(ads?: SiteAdsSettings) {
  const injectedRef = useRef(false);

  useEffect(() => {
    if (injectedRef.current || ads?.enabled === false || !ads?.global) return;
    injectedRef.current = true;
    const holder = document.createElement('div');
    holder.style.display = 'none';
    document.body.appendChild(holder);
    mountAdHtml(holder, ads.global);
  }, [ads?.enabled, ads?.global]);
}
