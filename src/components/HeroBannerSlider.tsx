import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { safeHttpUrl, safeImageUrl } from '../lib/utils';
import type { HeroBannerItem } from '../types';
import { REEL_FALLBACK_IMAGE } from './VideoCard';

interface HeroBannerSliderProps {
  banners: HeroBannerItem[];
  siteName: string;
  onOpenVideo: (id: string) => void;
}

export function HeroBannerSlider({ banners, siteName, onOpenVideo }: HeroBannerSliderProps) {
  const validBanners = banners
    .map((b) => ({
      ...b,
      safeImg: safeImageUrl(b.image),
    }))
    .filter((b) => Boolean(b.safeImg));

  const count = validBanners.length;
  const [state, setState] = useState<{
    index: number;
    prev: number | null;
    dir: 'ltr' | 'rtl';
    tick: number;
  }>({ index: 0, prev: null, dir: 'ltr', tick: 0 });
  const [paused, setPaused] = useState(false);
  const [failedMap, setFailedMap] = useState<Record<string, boolean>>({});
  const touchStartXRef = useRef<number | null>(null);

  const safeIndex = count > 0 ? state.index % count : 0;
  const safePrev =
    state.prev !== null && count > 1 && state.prev % count !== safeIndex
      ? state.prev % count
      : null;

  const goTo = useCallback(
    (nextIndex: number, dir: 'ltr' | 'rtl' = 'ltr') => {
      if (count <= 1) return;
      setState((curr) => {
        const curIdx = curr.index % count;
        const normalized = ((nextIndex % count) + count) % count;
        if (normalized === curIdx) return curr;
        return {
          index: normalized,
          prev: curIdx,
          dir,
          tick: curr.tick + 1,
        };
      });
    },
    [count]
  );

  const nextSlideLtr = useCallback(() => {
    goTo(safeIndex + 1, 'ltr');
  }, [goTo, safeIndex]);

  const prevSlideRtl = useCallback(() => {
    goTo(safeIndex - 1, 'rtl');
  }, [goTo, safeIndex]);

  // Reset index when banner list shrinks
  useEffect(() => {
    if (count > 0 && state.index >= count) {
      setState({ index: 0, prev: null, dir: 'ltr', tick: 0 });
    }
  }, [count, state.index]);

  // Smooth auto-advance strictly from LEFT TO RIGHT
  useEffect(() => {
    if (count <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setState((curr) => {
        const curIdx = curr.index % count;
        const nextIdx = (curIdx + 1) % count;
        return {
          index: nextIdx,
          prev: curIdx,
          dir: 'ltr',
          tick: curr.tick + 1,
        };
      });
    }, 3800);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;

  const current = validBanners[safeIndex];
  const previous = safePrev !== null ? validBanners[safePrev] : null;

  const handleBannerClick = (banner: (typeof validBanners)[number]) => {
    const rawLink = String(banner.link || '').trim();
    if (!rawLink) return;
    const videoMatch = rawLink.match(/^#v=([\w-]+)$/);
    if (videoMatch) {
      onOpenVideo(videoMatch[1]);
      return;
    }
    const safeUrl = safeHttpUrl(rawLink);
    if (safeUrl) {
      const a = document.createElement('a');
      a.href = safeUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    setPaused(true);
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX !== null) {
      const endX = e.changedTouches[0]?.clientX ?? startX;
      const dx = endX - startX;
      if (Math.abs(dx) > 40) {
        if (dx > 0) nextSlideLtr();
        else prevSlideRtl();
      }
    }
    window.setTimeout(() => setPaused(false), 1200);
  };

  const renderSlide = (
    item: (typeof validBanners)[number],
    animClass: string,
    keyStr: string,
    isActive: boolean
  ) => {
    const src = failedMap[item.id] ? REEL_FALLBACK_IMAGE : item.safeImg;
    const hasLink = Boolean(String(item.link || '').trim());
    const hasTitle = Boolean(String(item.title || '').trim());

    return (
      <div
        key={keyStr}
        className={`absolute inset-0 ${animClass} ${isActive ? 'z-[2]' : 'z-[1]'}`}
      >
        <div
          role={hasLink ? 'button' : undefined}
          tabIndex={hasLink && isActive ? 0 : undefined}
          onClick={hasLink ? () => handleBannerClick(item) : undefined}
          onKeyDown={
            hasLink
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleBannerClick(item);
                  }
                }
              : undefined
          }
          className={`relative h-full w-full ${hasLink ? 'cursor-pointer' : ''}`}
        >
          <img
            src={src}
            alt={item.title || siteName}
            referrerPolicy="no-referrer"
            onError={() =>
              setFailedMap((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: true }))
            }
            className="h-full w-full object-cover select-none"
            draggable={false}
          />
          {hasTitle && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 pb-8 pt-10">
              <div className="flex items-center justify-between gap-2">
                <h2 className="line-clamp-1 text-sm font-bold text-white sm:text-base">
                  {item.title}
                </h2>
                {hasLink && (
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-white/85" />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="group relative overflow-hidden rounded-2xl bg-white p-2 shadow-[0_20px_50px_rgba(0,0,0,0.22)]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      aria-roledescription="carousel"
      aria-label="হিরো ব্যানার স্লাইডার"
    >
      <div className="relative aspect-video overflow-hidden rounded-xl bg-[#111827]">
        {previous &&
          renderSlide(
            previous,
            state.dir === 'ltr' ? 'banner-out-ltr' : 'banner-out-rtl',
            `prev-${previous.id}-${state.tick}`,
            false
          )}
        {renderSlide(
          current,
          state.tick === 0
            ? ''
            : state.dir === 'ltr'
            ? 'banner-in-ltr'
            : 'banner-in-rtl',
          `curr-${current.id}-${state.tick}`,
          true
        )}

        {/* Prev / Next controls */}
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={prevSlideRtl}
              aria-label="আগের ব্যানার"
              className="absolute left-2.5 top-1/2 z-[4] flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/50 text-white opacity-85 backdrop-blur-xs transition hover:bg-[#dc2626] sm:opacity-0 sm:group-hover:opacity-100"
            >
              <ChevronLeft className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={nextSlideLtr}
              aria-label="পরের ব্যানার"
              className="absolute right-2.5 top-1/2 z-[4] flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/50 text-white opacity-85 backdrop-blur-xs transition hover:bg-[#dc2626] sm:opacity-0 sm:group-hover:opacity-100"
            >
              <ChevronRight className="h-4.5 w-4.5" />
            </button>

            {/* Pagination dots */}
            <div className="absolute inset-x-0 bottom-2.5 z-[4] flex items-center justify-center gap-1.5">
              {validBanners.map((b, i) => {
                const active = i === safeIndex;
                return (
                  <button
                    key={b.id}
                    type="button"
                    aria-label={`ব্যানার ${i + 1}`}
                    aria-current={active ? 'true' : undefined}
                    onClick={() => goTo(i, 'ltr')}
                    className={`h-2 cursor-pointer rounded-full transition-all duration-200 ${
                      active
                        ? 'w-6 bg-white shadow-sm'
                        : 'w-2 bg-white/55 hover:bg-white/85'
                    }`}
                  />
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
