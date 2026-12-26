import { Fragment, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Bell,
  Clapperboard,
  Download,
  Eye,
  Flame,
  Headphones,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  Play,
  Search,
  ShieldCheck,
  Smartphone,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  bn,
  getDownloadAdUrl,
  money,
  PLATFORM_LABEL,
  safeHttpUrl,
  safeImageUrl,
} from '../lib/utils';
import type { SiteSettings, UserProfile, VideoItem, VideoTab } from '../types';
import { AdSlot, StickyAd } from './AdSlot';
import { BrandWordmark } from './BrandWordmark';
import { HeroBannerSlider } from './HeroBannerSlider';
import { useToast } from './ToastProvider';
import { REEL_FALLBACK_IMAGE, VideoCard } from './VideoCard';

interface SiteViewProps {
  settings: SiteSettings;
  videos: VideoItem[];
  videosLoading: boolean;
  videosError: boolean;
  user: User | null;
  isAdmin?: boolean;
  profile: UserProfile | null;
  unreadNotesCount: number;
  onOpenAuth: (mode?: 'in' | 'up') => void;
  onOpenNotifications: () => void;
  onOpenWallet: (tab?: 'dep' | 'wd' | 'his') => void;
  onOpenVideo: (id: string) => void;
  onOpenAdmin?: () => void;
}

export function SiteView({
  settings,
  videos,
  videosLoading,
  videosError,
  user,
  isAdmin = false,
  profile,
  unreadNotesCount,
  onOpenAuth,
  onOpenNotifications,
  onOpenWallet,
  onOpenVideo,
  onOpenAdmin,
}: SiteViewProps) {
  const { toast } = useToast();
  const [tab, setTab] = useState<VideoTab>('all');
  const [queryText, setQueryText] = useState('');
  const [featuredImgFailed, setFeaturedImgFailed] = useState(false);
  const [offerImgFailed, setOfferImgFailed] = useState(false);
  const catalogRef = useRef<HTMLDivElement>(null);

  const siteName = settings.siteName?.trim() || 'Love♡Zone';
  const logoUrl = safeImageUrl(settings.logo);
  const customHeroBg = safeImageUrl(settings.heroBg);
  const heroBanners = useMemo(
    () =>
      Array.isArray(settings.heroBanners)
        ? settings.heroBanners.filter((b) => Boolean(safeImageUrl(b.image)))
        : [],
    [settings.heroBanners]
  );

  const stats = useMemo(() => {
    let shorts = 0;
    let regular = 0;
    let photos = 0;
    let totalViews = 0;
    for (const v of videos) {
      if (v.platform === 'image') photos++;
      else if (v.ratio === '9/16') shorts++;
      else regular++;
      totalViews += Number(v.views) || 0;
    }
    return { all: videos.length, video: regular, shorts, photos, totalViews };
  }, [videos]);

  const featuredVideo = useMemo(() => {
    if (videos.length === 0) return null;
    return videos.find((v) => v.platform !== 'image' && v.ratio === '16/9') || videos[0];
  }, [videos]);

  const offerItem = useMemo(() => {
    if (videos.length === 0) return null;
    const paid = videos.find((v) => v.paid && v.id !== featuredVideo?.id);
    if (paid) return paid;
    const another = videos.find((v) => v.id !== featuredVideo?.id);
    return another || featuredVideo;
  }, [videos, featuredVideo]);

  const firstByType = useMemo(() => {
    return {
      video: videos.find((v) => v.platform !== 'image' && v.ratio !== '9/16'),
      shorts: videos.find((v) => v.platform !== 'image' && v.ratio === '9/16'),
      image: videos.find((v) => v.platform === 'image'),
    };
  }, [videos]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return videos.filter((v) => {
      if (tab === 'image' && v.platform !== 'image') return false;
      if (tab === 'shorts' && (v.platform === 'image' || v.ratio !== '9/16')) return false;
      if (tab === 'video' && (v.platform === 'image' || v.ratio === '9/16')) return false;
      if (q && !v.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [videos, tab, queryText]);

  const socialLinks = [
    { label: 'Facebook', url: safeHttpUrl(settings.facebook) },
    { label: 'Telegram', url: safeHttpUrl(settings.telegram) },
    { label: 'YouTube', url: safeHttpUrl(settings.youtube) },
    {
      label: 'WhatsApp',
      url: settings.whatsapp
        ? `https://wa.me/${String(settings.whatsapp).replace(/\D/g, '')}`
        : '',
    },
  ].filter((item) => Boolean(item.url));

  const feedEvery = Math.max(1, Number(settings.ads?.feedEvery) || 8);

  const featuredThumb =
    featuredVideo && !featuredImgFailed
      ? safeImageUrl(
          featuredVideo.thumb ||
            featuredVideo.thumbAuto ||
            (featuredVideo.platform === 'image' && !featuredVideo.paid ? featuredVideo.url : '')
        )
      : '';

  const offerThumb =
    offerItem && !offerImgFailed
      ? safeImageUrl(
          offerItem.thumb ||
            offerItem.thumbAuto ||
            (offerItem.platform === 'image' && !offerItem.paid ? offerItem.url : '')
        )
      : '';

  const scrollToCatalog = (targetTab?: VideoTab) => {
    if (targetTab) setTab(targetTab);
    window.requestAnimationFrame(() => {
      catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleQuickDownload = (video: VideoItem) => {
    if (video.paid) {
      onOpenVideo(video.id);
      return;
    }
    const adUrl = getDownloadAdUrl(settings, video.downloadUrl, video.url);
    if (!adUrl) {
      toast('বিজ্ঞাপন দেখানো যাচ্ছে না, আগে অ্যাড লিংক সেট করুন');
      return;
    }
    toast('বিজ্ঞাপন খোলা হচ্ছে...');
    const a = document.createElement('a');
    a.href = adUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f7f9] text-[#111827]">
      {/* Clean White Sticky Header */}
      <header className="sticky top-0 z-50 border-b border-[#e5e7eb] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-[64px] max-w-[1280px] items-center gap-3 px-4 sm:px-6 lg:gap-8">
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setTab('all');
              setQueryText('');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex shrink-0 items-center gap-2 whitespace-nowrap"
          >
            {logoUrl ? (
              <img src={logoUrl} alt={siteName} className="h-8 max-w-[155px] object-contain" />
            ) : (
              <BrandWordmark name={siteName} size="lg" tone="light" />
            )}
          </a>

          {/* Single-line navigation links */}
          <nav className="hidden items-center gap-6 text-sm font-semibold text-[#4b5563] md:flex">
            {(
              [
                ['all', 'সব সংগ্রহ'],
                ['video', 'ভিডিও'],
                ['shorts', 'শর্টস'],
                ['image', 'ছবি'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => scrollToCatalog(key)}
                className={`cursor-pointer whitespace-nowrap border-b-2 py-1 transition ${
                  tab === key
                    ? 'border-[#dc2626] text-[#dc2626]'
                    : 'border-transparent hover:text-[#111827]'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex-1" />

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="নোটিফিকেশন"
              className="relative inline-flex h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#e5e7eb] bg-[#f9fafb] px-2.5 text-[#374151] transition hover:border-[#dc2626]/40 hover:text-[#dc2626]"
            >
              <Bell className="h-4.5 w-4.5" />
              {unreadNotesCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#dc2626] px-1 text-[10px] font-bold text-white tabular-nums">
                  {bn(unreadNotesCount)}
                </span>
              )}
            </button>

            {user ? (
              <>
                {isAdmin && onOpenAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#a855f7]/35 bg-[#241630] px-3.5 text-xs font-bold text-[#f5effa] shadow-xs transition hover:brightness-110 sm:text-sm"
                  >
                    <LayoutDashboard className="h-4 w-4 text-[#facc15]" />
                    <span className="hidden sm:inline">ড্যাশবোর্ড</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenWallet('dep')}
                  className="brand-btn inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-bold tabular-nums"
                >
                  <Wallet className="h-4 w-4" />
                  <span>{money(profile?.balance)}</span>
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenAuth('in')}
                  className="brand-btn h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-4 text-xs font-bold sm:px-5 sm:text-sm"
                >
                  লগইন
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('up')}
                  className="h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-[#dc2626] bg-white px-4 text-xs font-bold text-[#dc2626] transition hover:bg-[#fef2f2] sm:px-5 sm:text-sm"
                >
                  সাইন আপ
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 sm:px-6">
        <AdSlot ads={settings.ads} isAdmin={isAdmin} position="hero" />

        {/* Storefront Split Hero Banner Card (matching Image 1) */}
        <section className="hero-storefront relative mt-5 overflow-hidden rounded-3xl border border-[#eceef2] shadow-[0_14px_38px_rgba(17,24,39,0.08)]">
          {customHeroBg && (
            <>
              <img
                src={customHeroBg}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#f8f9fb]/95 via-[#f8f9fb]/80 to-[#dc2626]/85"
              />
            </>
          )}

          <div className="relative z-10 grid items-stretch gap-8 p-6 sm:p-9 lg:grid-cols-[1.1fr_1fr] lg:gap-10 lg:p-12">
            {/* Left Light Side */}
            <div className="flex flex-col justify-center">
              <div className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-xs font-bold text-[#e84388] shadow-xs">
                <Zap className="h-3.5 w-3.5 fill-[#f97316] text-[#f97316]" />
                <BrandWordmark name={siteName} size="sm" tone="light" className="!text-[13px]" />
              </div>

              <h1
                className="text-[2rem] font-extrabold leading-[1.18] tracking-tight text-[#111827] sm:text-[2.6rem] lg:text-[3.1rem]"
                style={{ textWrap: 'balance' }}
              >
                {settings.heroTitle ? settings.heroTitle : 'সেরা ভিডিও, শর্টস ও ছবি এক জায়গায়'}
              </h1>

              <p className="mt-3 max-w-[46ch] text-[15px] leading-relaxed text-[#4b5563] sm:text-base">
                {settings.heroText ||
                  'নতুন নতুন ভিডিও, শর্টস ও ছবি প্রতিদিন। ফ্রি দেখুন, সরাসরি ডাউনলোড করুন অথবা প্রিমিয়াম আনলক করুন।'}
              </p>

              {settings.announce && (
                <div className="mt-3.5 max-w-md rounded-xl border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2 text-xs font-semibold text-[#991b1b]">
                  {settings.announce}
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    featuredVideo ? onOpenVideo(featuredVideo.id) : scrollToCatalog('all')
                  }
                  className="brand-btn inline-flex h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-6 text-sm font-bold"
                >
                  <span>{featuredVideo ? 'এখনই দেখুন' : 'সংগ্রহ দেখুন'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToCatalog('all')}
                  className="inline-flex h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#d1d5db] bg-white px-5 text-sm font-bold text-[#111827] transition hover:border-[#dc2626] hover:text-[#dc2626]"
                >
                  সব তালিকা
                </button>
              </div>
            </div>

            {/* Right Vibrant Red Side Showcase Card (Left-to-Right Banner Slider) */}
            <div className="flex flex-col justify-center">
              {heroBanners.length > 0 ? (
                <HeroBannerSlider
                  banners={heroBanners}
                  siteName={siteName}
                  onOpenVideo={onOpenVideo}
                />
              ) : featuredVideo ? (
                <a
                  href={`#v=${encodeURIComponent(featuredVideo.id)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenVideo(featuredVideo.id);
                  }}
                  className="group relative block overflow-hidden rounded-2xl bg-white p-2 shadow-[0_20px_50px_rgba(0,0,0,0.22)] transition duration-200 hover:-translate-y-1"
                >
                  <div className="relative aspect-video overflow-hidden rounded-xl bg-[#111827]">
                    <img
                      src={featuredThumb || REEL_FALLBACK_IMAGE}
                      alt={featuredVideo.title}
                      referrerPolicy="no-referrer"
                      onError={() => setFeaturedImgFailed(true)}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                    <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#dc2626] pl-0.5 shadow-lg transition group-hover:scale-110 group-hover:bg-[#dc2626] group-hover:text-white">
                      <Play className="h-6 w-6 fill-current" />
                    </span>
                    <div className="absolute inset-x-0 bottom-0 p-3.5">
                      <div className="flex items-center gap-2 text-[11px] font-semibold text-white/90 tabular-nums">
                        <span>{PLATFORM_LABEL[featuredVideo.platform] || featuredVideo.platform}</span>
                        <span aria-hidden="true">·</span>
                        <span>{featuredVideo.paid ? money(featuredVideo.price) : 'FREE'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{bn(featuredVideo.views || 0)} ভিউ</span>
                      </div>
                      <h2 className="mt-0.5 line-clamp-1 text-base font-bold text-white sm:text-lg">
                        {featuredVideo.title}
                      </h2>
                    </div>
                  </div>
                </a>
              ) : (
                <div className="relative aspect-video overflow-hidden rounded-2xl bg-white p-2 shadow-[0_20px_50px_rgba(0,0,0,0.2)]">
                  <img
                    src={REEL_FALLBACK_IMAGE}
                    alt={siteName}
                    className="h-full w-full rounded-xl object-cover"
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Colorful Quick Category Cards Row (matching Image 1's red + royal blue tiles) */}
        <section className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              key: 'video' as VideoTab,
              title: 'পূর্ণ ভিডিও',
              subtitle: `${bn(stats.video)} টি ভিডিও`,
              bg: 'bg-gradient-to-br from-[#ef4444] to-[#dc2626]',
              thumb: safeImageUrl(firstByType.video?.thumb || firstByType.video?.thumbAuto),
              Icon: Clapperboard,
            },
            {
              key: 'shorts' as VideoTab,
              title: 'শর্টস ভিডিও',
              subtitle: `${bn(stats.shorts)} টি শর্টস`,
              bg: 'bg-gradient-to-br from-[#3b82f6] to-[#1d4ed8]',
              thumb: safeImageUrl(firstByType.shorts?.thumb || firstByType.shorts?.thumbAuto),
              Icon: Smartphone,
            },
            {
              key: 'image' as VideoTab,
              title: 'ছবি গ্যালারি',
              subtitle: `${bn(stats.photos)} টি ছবি`,
              bg: 'bg-gradient-to-br from-[#10b981] to-[#047857]',
              thumb: safeImageUrl(
                firstByType.image?.thumb ||
                  firstByType.image?.thumbAuto ||
                  (firstByType.image && !firstByType.image.paid ? firstByType.image.url : '')
              ),
              Icon: ImageIcon,
            },
          ].map(({ key, title, subtitle, bg, thumb, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => scrollToCatalog(key)}
              className={`${bg} group flex cursor-pointer items-center justify-between gap-4 overflow-hidden rounded-2xl p-4 text-left text-white shadow-[0_10px_24px_rgba(17,24,39,0.12)] transition duration-200 hover:-translate-y-0.5 hover:brightness-105`}
            >
              <div className="min-w-0">
                <div className="text-lg font-extrabold leading-tight">{title}</div>
                <div className="mt-0.5 text-xs font-medium text-white/85 tabular-nums">
                  {videosLoading ? 'লোড হচ্ছে...' : subtitle}
                </div>
                <span className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-white">
                  দেখুন <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
              <div className="flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/18 backdrop-blur-xs">
                {thumb ? (
                  <img
                    src={thumb}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <Icon className="h-7 w-7 text-white/90" />
                )}
              </div>
            </button>
          ))}
        </section>

        {/* Soft Light-Gray Trust / Feature Strip (matching Image 1) */}
        <section className="mt-5 grid grid-cols-2 gap-3 rounded-2xl border border-[#eceef2] bg-white px-4 py-4 shadow-[0_2px_12px_rgba(17,24,39,0.03)] sm:grid-cols-3 lg:grid-cols-5">
          {[
            { Icon: Zap, title: 'ফ্রি অ্যাক্সেস', sub: 'প্রতিদিন নতুন কন্টেন্ট', color: 'text-[#ea580c] bg-[#fff7ed]' },
            { Icon: ShieldCheck, title: 'নিরাপদ পেমেন্ট', sub: 'bKash ও Nagad সাপোর্ট', color: 'text-[#2563eb] bg-[#eff6ff]' },
            { Icon: Headphones, title: '২৪/৭ সাপোর্ট', sub: 'সরাসরি লাইভ চ্যাট', color: 'text-[#7c3aed] bg-[#f5f3ff]' },
            { Icon: Download, title: 'সরাসরি ডাউনলোড', sub: 'এক ক্লিকে ফাইল সেভ', color: 'text-[#059669] bg-[#ecfdf5]' },
            { Icon: Flame, title: 'সেরা সংগ্রহ', sub: `${bn(stats.totalViews)} মোট ভিউ`, color: 'text-[#dc2626] bg-[#fef2f2]' },
          ].map(({ Icon, title, sub, color }) => (
            <div key={title} className="flex items-center gap-2.5">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${color}`}>
                <Icon className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-[13px] font-bold text-[#111827]">{title}</div>
                <div className="truncate text-[11px] text-[#6b7280] tabular-nums">{sub}</div>
              </div>
            </div>
          ))}
        </section>

        <AdSlot ads={settings.ads} isAdmin={isAdmin} position="top" />

        {/* Main Collection Header + Search + Segmented Filter Tabs */}
        <div ref={catalogRef} className="mt-9 scroll-mt-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#111827]">
                সেরা ভিডিও ও সংগ্রহ
              </h2>
              <p className="mt-0.5 text-sm text-[#6b7280]">
                আপনার পছন্দের ভিডিও, শর্টস ও ছবি সহজে খুঁজুন ও দেখুন
              </p>
            </div>

            <label className="flex min-w-[220px] max-w-[340px] flex-1 items-center gap-2.5 rounded-full border border-[#d1d5db] bg-white px-4 py-2 shadow-xs transition focus-within:border-[#dc2626]">
              <Search className="h-4 w-4 shrink-0 text-[#9ca3af]" />
              <input
                type="search"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="টাইটেল দিয়ে খুঁজুন..."
                className="w-full bg-transparent text-sm text-[#111827] placeholder-[#9ca3af] outline-none"
              />
            </label>
          </div>

          <div className="no-scrollbar mb-5 mt-4 flex gap-2 overflow-x-auto pb-1">
            {(
              [
                ['all', 'সব', stats.all],
                ['video', 'ভিডিও', stats.video],
                ['shorts', 'শর্টস', stats.shorts],
                ['image', 'ছবি', stats.photos],
              ] as const
            ).map(([key, label, count]) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-bold transition tabular-nums ${
                    active
                      ? 'brand-btn'
                      : 'border border-[#e5e7eb] bg-white text-[#4b5563] hover:border-[#dc2626]/40 hover:text-[#dc2626]'
                  }`}
                >
                  <span>{label}</span>
                  <span className={active ? 'text-white/85' : 'text-[#9ca3af]'}>{bn(count)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Media Grid + Right Special Offer Banner Card (matching Image 1) */}
        <div className="grid gap-5 lg:grid-cols-[1fr_260px] lg:items-start">
          <div>
            {videosLoading ? (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="store-card space-y-2.5 rounded-2xl p-3">
                    <div className="vid-skeleton aspect-[4/3] rounded-xl" />
                    <div className="vid-skeleton h-4 w-4/5 rounded" />
                    <div className="vid-skeleton h-3 w-2/5 rounded" />
                    <div className="vid-skeleton h-9 w-full rounded-lg" />
                  </div>
                ))}
              </div>
            ) : videosError ? (
              <div className="rounded-2xl border border-[#fecaca] bg-[#fef2f2] px-6 py-12 text-center text-sm font-medium text-[#991b1b]">
                ভিডিও লোড করা যায়নি। দয়া করে পরে আবার চেষ্টা করুন।
              </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#d1d5db] bg-white px-6 py-16 text-center">
                <img
                  src={REEL_FALLBACK_IMAGE}
                  alt=""
                  className="mx-auto mb-3.5 h-24 w-36 rounded-xl object-cover opacity-80"
                />
                <p className="text-sm font-semibold text-[#6b7280]">কোনো ভিডিও বা ছবি পাওয়া যায়নি</p>
              </div>
            ) : (
              <div
                className={`grid gap-3.5 sm:gap-4 ${
                  tab === 'shorts'
                    ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
                    : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4'
                }`}
              >
                {filtered.map((video, idx) => (
                  <Fragment key={video.id}>
                    <VideoCard
                      video={video}
                      index={idx}
                      onOpen={onOpenVideo}
                      onQuickDownload={handleQuickDownload}
                    />
                    {(idx + 1) % feedEvery === 0 && settings.ads?.enabled && settings.ads.feed && !isAdmin && (
                      <div className="col-span-full">
                        <AdSlot ads={settings.ads} isAdmin={isAdmin} position="feed" className="!my-1" />
                      </div>
                    )}
                  </Fragment>
                ))}
              </div>
            )}
          </div>

          {/* Right Vertical Crimson Special Offer / Featured Spotlight Card */}
          <aside className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-[#dc2626] via-[#c81e1e] to-[#991b1b] p-5 text-white shadow-[0_14px_34px_rgba(185,28,28,0.28)] lg:sticky lg:top-20">
            <div className="inline-flex items-center gap-1 rounded-full bg-white/18 px-3 py-1 text-[11px] font-bold tracking-wider text-white">
              <Flame className="h-3.5 w-3.5 text-[#facc15]" /> বিশেষ ফিচার্ড
            </div>

            <h3 className="mt-3 font-serif text-2xl font-extrabold leading-tight italic">
              SPECIAL PICK
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-white/85">
              {offerItem
                ? offerItem.paid
                  ? `মাত্র ${money(offerItem.price)} দিয়ে এখনই আনলক করুন`
                  : 'ফ্রিতে এখনই দেখুন ও সংরক্ষণ করুন'
                : 'আমাদের সেরা সংগ্রহ এক নজরে দেখুন'}
            </p>

            {offerItem && (
              <div className="mt-4 overflow-hidden rounded-2xl bg-white p-1.5 shadow-md">
                <img
                  src={offerThumb || REEL_FALLBACK_IMAGE}
                  alt={offerItem.title}
                  referrerPolicy="no-referrer"
                  onError={() => setOfferImgFailed(true)}
                  className="aspect-[4/3] w-full rounded-xl object-cover"
                />
                <div className="px-1.5 pb-1 pt-2 text-[#111827]">
                  <div className="line-clamp-1 text-xs font-bold">{offerItem.title}</div>
                  <div className="mt-0.5 flex items-center justify-between text-[11px] text-[#6b7280] tabular-nums">
                    <span>{PLATFORM_LABEL[offerItem.platform] || offerItem.platform}</span>
                    <span className="font-bold text-[#dc2626]">
                      {offerItem.paid ? money(offerItem.price) : 'FREE'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => (offerItem ? onOpenVideo(offerItem.id) : scrollToCatalog('all'))}
              className="mt-4 inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white px-4 text-xs font-extrabold text-[#dc2626] shadow-sm transition hover:bg-[#fef2f2]"
            >
              {offerItem?.paid ? (
                <>
                  <Lock className="h-3.5 w-3.5" /> আনলক করুন
                </>
              ) : (
                <>
                  <span>এখনই দেখুন</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </aside>
        </div>

        <AdSlot ads={settings.ads} isAdmin={isAdmin} position="bottom" />
      </main>

      {/* Clean Light Footer */}
      <footer className="mt-14 border-t border-[#e5e7eb] bg-white pb-24 pt-9">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <div className="flex flex-col items-center justify-between gap-5 sm:flex-row">
            <div className="flex items-center gap-2">
              {logoUrl ? (
                <img src={logoUrl} alt={siteName} className="h-7 max-w-[140px] object-contain" />
              ) : (
                <BrandWordmark name={siteName} size="md" tone="light" />
              )}
            </div>

            {socialLinks.length > 0 && (
              <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-semibold">
                {socialLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#4b5563] transition hover:text-[#dc2626]"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="my-5 h-px bg-[#eceef2]" />

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#6b7280]">
            <span>© {new Date().getFullYear()} {siteName}. সর্বস্বত্ব সংরক্ষিত।</span>
            {stats.totalViews > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Eye className="h-3.5 w-3.5 text-[#dc2626]" /> {bn(stats.totalViews)} মোট ভিউ
              </span>
            )}
          </div>
        </div>
      </footer>

      <StickyAd ads={settings.ads} isAdmin={isAdmin} />
    </div>
  );
}
