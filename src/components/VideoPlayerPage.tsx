import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  increment,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Film,
  Lock,
  Play,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { apiGetPublicVideo, apiGetVideoSource, apiRecordView } from '../lib/api';
import { db } from '../lib/firebase';
import {
  bn,
  copyText,
  getDownloadAdUrl,
  money,
  parseVideo,
  PLATFORM_LABEL,
  safeHttpUrl,
  safeImageUrl,
} from '../lib/utils';
import type { SiteSettings, UserProfile, VideoItem } from '../types';
import { AdSlot } from './AdSlot';
import { ConfirmModal } from './ConfirmModal';
import { Modal } from './Modal';
import { useToast } from './ToastProvider';

type StagePhase =
  | 'loading'
  | 'notfound'
  | 'locked'
  | 'verify_ask'
  | 'verify_wait'
  | 'verify_done'
  | 'preplay'
  | 'playing_loading'
  | 'playing'
  | 'no_url';

const gateDoneCache: Record<string, boolean> = {};
const preDoneCache: Record<string, boolean> = {};

interface VideoPlayerPageProps {
  videoId: string;
  initialVideo?: VideoItem | null;
  settings: SiteSettings;
  user: User | null;
  isAdmin?: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onOpenWallet: (tab?: 'dep' | 'wd' | 'his') => void;
}

export function VideoPlayerPage({
  videoId,
  initialVideo,
  settings,
  user,
  isAdmin = false,
  profile,
  onClose,
  onRequireAuth,
  onOpenWallet,
}: VideoPlayerPageProps) {
  const { toast } = useToast();
  const [video, setVideo] = useState<VideoItem | null>(initialVideo || null);
  const [phase, setPhase] = useState<StagePhase>('loading');
  const [playUrl, setPlayUrl] = useState('');
  const [customDlUrl, setCustomDlUrl] = useState('');
  const [allowDownloadOverride, setAllowDownloadOverride] = useState<boolean | null>(null);
  const [buyBusy, setBuyBusy] = useState(false);
  const [showBuyConfirm, setShowBuyConfirm] = useState(false);
  const [showAdModal, setShowAdModal] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);

  // Verify gate state
  const [verifyStep, setVerifyStep] = useState(0);
  const [verifyCountdown, setVerifyCountdown] = useState(0);
  const verifyStartRef = useRef(0);

  // Pre-play ad state
  const [preCountdown, setPreCountdown] = useState(0);
  const [preReady, setPreReady] = useState(false);

  const countedViewRef = useRef(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const verifyCfg = settings.verify || {};
  const verifyUrls = String(verifyCfg.urls || verifyCfg.url || '')
    .split(/\r?\n/)
    .map((x) => safeHttpUrl(x))
    .filter(Boolean);
  const verifyStepsTotal = Math.max(1, Math.min(5, Number(verifyCfg.steps) || 1));
  const verifySeconds = Number(verifyCfg.seconds) || 5;

  const isGateSatisfied = useCallback(
    (v: VideoItem) => {
      if (verifyCfg.enabled === false || verifyUrls.length === 0) return true;
      if (v.paid && verifyCfg.skipPaid !== false) return true;
      if (gateDoneCache[v.id]) return true;
      const mode = verifyCfg.mode || 'video';
      try {
        if (mode === 'session' && sessionStorage.getItem('vg_ok')) return true;
        if (
          mode === 'hour' &&
          Date.now() - (Number(localStorage.getItem('vg_t')) || 0) < 3600000
        ) {
          return true;
        }
      } catch {
        // ignore storage errors
      }
      return false;
    },
    [verifyCfg.enabled, verifyCfg.mode, verifyCfg.skipPaid, verifyUrls.length]
  );

  const markGateDone = useCallback((vid: string) => {
    gateDoneCache[vid] = true;
    try {
      sessionStorage.setItem('vg_ok', '1');
      localStorage.setItem('vg_t', String(Date.now()));
    } catch {
      // ignore storage errors
    }
  }, []);

  const startRealPlay = useCallback(
    async (v: VideoItem) => {
      setPhase('playing_loading');
      try {
        let resolvedUrl = v.url || '';
        let resolvedDlUrl = v.downloadUrl || '';
        let resolvedAllowDl = v.allowDownload !== false;
        if (v.paid) {
          const src = await apiGetVideoSource(v.id);
          resolvedUrl = src.url || '';
          resolvedDlUrl = src.downloadUrl || '';
          if (typeof src.allowDownload === 'boolean') {
            resolvedAllowDl = src.allowDownload;
          }
        }
        const safe = safeHttpUrl(resolvedUrl);
        if (!safe) {
          setPhase('no_url');
          return;
        }
        setPlayUrl(safe);
        setCustomDlUrl(safeHttpUrl(resolvedDlUrl));
        setAllowDownloadOverride(resolvedAllowDl);
        setPhase('playing');
        if (!countedViewRef.current) {
          countedViewRef.current = true;
          void apiRecordView(v.id);
        }
      } catch {
        setPhase('locked');
        toast('আনলক করা নেই');
      }
    },
    [toast]
  );

  const enterPlayOrPreplay = useCallback(
    (v: VideoItem) => {
      const ads = settings.ads || {};
      const shouldPreplay = Boolean(ads.enabled && ads.preplay && !preDoneCache[v.id]);
      if (!shouldPreplay) {
        startRealPlay(v);
        return;
      }
      const secs = Number(ads.preplaySeconds) || 5;
      setPreCountdown(secs);
      setPreReady(false);
      setPhase('preplay');
    },
    [settings.ads, startRealPlay]
  );

  const enterGateOrPlay = useCallback(
    (v: VideoItem) => {
      if (isGateSatisfied(v)) {
        enterPlayOrPreplay(v);
        return;
      }
      verifyStartRef.current = Math.floor(Math.random() * verifyUrls.length);
      setVerifyStep(0);
      setPhase('verify_ask');
    },
    [isGateSatisfied, enterPlayOrPreplay, verifyUrls.length]
  );

  // Load video and check purchase status
  useEffect(() => {
    let active = true;
    countedViewRef.current = false;
    setBgFailed(false);
    setAllowDownloadOverride(null);

    async function load() {
      setPhase('loading');
      try {
        let v = initialVideo || null;
        if (!v || v.id !== videoId) {
          v = await apiGetPublicVideo(videoId);
          if (!v) {
            if (active) {
              setVideo(null);
              setPhase('notfound');
            }
            return;
          }
        }

        if (!v || v.hidden || v.platform === 'youtube') {
          if (active) {
            setVideo(null);
            setPhase('notfound');
          }
          return;
        }

        if (!active) return;
        setVideo(v);

        if (!v.paid) {
          enterGateOrPlay(v);
          return;
        }

        if (!user) {
          setPhase('locked');
          return;
        }

        const purSnap = await getDoc(doc(db, 'purchases', `${user.uid}_${v.id}`));
        if (!active) return;
        if (purSnap.exists()) {
          enterGateOrPlay(v);
        } else {
          setPhase('locked');
        }
      } catch {
        if (active) setPhase('notfound');
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [videoId, user?.uid, initialVideo, enterGateOrPlay]);

  // Verify countdown timer
  useEffect(() => {
    if (phase !== 'verify_wait' || !video) return;
    const t0 = Date.now();
    setVerifyCountdown(verifySeconds);
    const iv = window.setInterval(() => {
      const left = verifySeconds - Math.floor((Date.now() - t0) / 1000);
      if (left > 0) {
        setVerifyCountdown(left);
        return;
      }
      window.clearInterval(iv);
      const nextStep = verifyStep + 1;
      if (nextStep < verifyStepsTotal) {
        setVerifyStep(nextStep);
        setPhase('verify_ask');
        return;
      }
      markGateDone(video.id);
      setPhase('verify_done');
    }, 500);
    return () => window.clearInterval(iv);
  }, [phase, verifyStep, verifySeconds, verifyStepsTotal, video, markGateDone]);

  // Pre-play countdown timer
  useEffect(() => {
    if (phase !== 'preplay') return;
    const secs = Number(settings.ads?.preplaySeconds) || 5;
    const t0 = Date.now();
    setPreCountdown(secs);
    setPreReady(false);
    const iv = window.setInterval(() => {
      const left = secs - Math.floor((Date.now() - t0) / 1000);
      if (left > 0) {
        setPreCountdown(left);
        return;
      }
      window.clearInterval(iv);
      setPreCountdown(0);
      setPreReady(true);
    }, 500);
    return () => window.clearInterval(iv);
  }, [phase, settings.ads?.preplaySeconds]);

  const handleConfirmPurchase = async () => {
    if (!video || !user) return;
    setShowBuyConfirm(false);
    const bal = Number(profile?.balance) || 0;
    if (bal < video.price) {
      toast('ব্যালেন্স কম, আগে ডিপোজিট করুন');
      onOpenWallet('dep');
      return;
    }
    setBuyBusy(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.uid), { balance: increment(-video.price) });
      batch.set(doc(db, 'purchases', `${user.uid}_${video.id}`), {
        uid: user.uid,
        vid: video.id,
        title: video.title,
        price: video.price,
        at: serverTimestamp(),
      });
      await batch.commit();
      toast('আনলক হয়েছে');
      enterGateOrPlay(video);
    } catch {
      toast('কেনা যায়নি, আবার চেষ্টা করুন');
    } finally {
      setBuyBusy(false);
    }
  };

  const handleStartVerifyStep = () => {
    const targetUrl = verifyUrls[(verifyStartRef.current + verifyStep) % verifyUrls.length];
    if (targetUrl) {
      try {
        window.open(targetUrl, '_blank', 'noopener,noreferrer');
      } catch {
        // ignore popup blocker
      }
    }
    setPhase('verify_wait');
  };

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/#v=${encodeURIComponent(videoId)}`;
    const ok = await copyText(shareUrl);
    if (ok) toast('লিংক কপি হয়েছে');
  };

  const isPortrait = video?.ratio === '9/16';
  const isImagePost = video?.platform === 'image';
  const allowDownload =
    allowDownloadOverride !== null ? allowDownloadOverride : video?.allowDownload !== false;
  const bgSrc =
    video && !bgFailed
      ? safeImageUrl(video.thumb || video.thumbAuto || (isImagePost && !video.paid ? video.url : ''))
      : '';
  const parsedEmbed = playUrl && !isImagePost ? parseVideo(playUrl) : null;
  const showDownloadBtn = phase === 'playing' && allowDownload;
  const shareUrl = `${window.location.origin}/#v=${encodeURIComponent(videoId)}`;
  const shareTitle = video?.title || settings.siteName?.trim() || 'Love♡Zone';

  const handleDownload = () => {
    const adUrl = getDownloadAdUrl(settings, customDlUrl, playUrl);
    if (adUrl) {
      toast('বিজ্ঞাপন খোলা হচ্ছে...');
      const a = document.createElement('a');
      a.href = adUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    if (settings.ads?.enabled && (settings.ads.preplay || settings.ads.player || settings.ads.bottom)) {
      setShowAdModal(true);
      return;
    }
    toast('বিজ্ঞাপন লিংক সেট করা হয়নি');
  };

  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto overscroll-contain bg-[#f6f7f9] text-[#111827]">
      {/* Top sticky player header */}
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-[#e5e7eb] bg-white/95 px-4 py-2.5 backdrop-blur-md">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-[#f9fafb] px-4 text-sm font-bold text-[#111827] transition hover:border-[#dc2626] hover:text-[#dc2626]"
        >
          <ArrowLeft className="h-4 w-4 text-[#dc2626]" /> ফিরুন
        </button>
        <b className="min-w-0 flex-1 truncate text-sm font-bold text-[#111827]">
          {video?.title || ''}
        </b>
      </div>

      <div className="mx-auto max-w-[1000px] px-4 pb-24 pt-5">
        <AdSlot ads={settings.ads} isAdmin={isAdmin} position="playerTop" />

        {/* Stage (dark cinema screen for comfortable viewing) */}
        <div
          className={`relative mx-auto overflow-hidden rounded-2xl border border-[#e5e7eb] bg-black shadow-[0_18px_46px_rgba(17,24,39,0.18)] ${
            isPortrait
              ? 'aspect-[9/16] max-w-[min(420px,calc((100svh-140px)*0.5625))]'
              : 'aspect-video'
          }`}
        >
          {bgSrc && phase !== 'playing' && (
            <img
              src={bgSrc}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setBgFailed(true)}
              className={`absolute inset-0 h-full w-full object-cover ${
                phase === 'locked' ? 'scale-105 brightness-50 blur-sm' : 'brightness-[0.4]'
              }`}
            />
          )}

          {phase === 'loading' || phase === 'playing_loading' ? (
            <div className="absolute inset-0 flex items-center justify-center bg-[#0b0b0f]/80">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-[#ef4444]" />
            </div>
          ) : null}

          {phase === 'notfound' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0b0b0f]/85 p-6 text-center">
              <Film className="h-11 w-11 text-white/60" />
              <p className="text-base text-white">ভিডিওটি পাওয়া যায়নি</p>
            </div>
          )}

          {phase === 'no_url' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0b0b0f]/85 p-6 text-center">
              <AlertTriangle className="h-10 w-10 text-[#f97316]" />
              <p className="text-base text-white">ভিডিও লিংক পাওয়া যায়নি</p>
            </div>
          )}

          {phase === 'locked' && video && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 overflow-y-auto bg-[#0b0b0f]/78 p-5 text-center backdrop-blur-xs">
              <Lock className="h-10 w-10 text-[#f97316]" />
              <span className="text-xs font-bold tracking-[0.16em] text-[#fca5a5]">
                পেইড কন্টেন্ট
              </span>
              <div className="text-3xl font-extrabold text-white tabular-nums">
                {money(video.price)}
              </div>

              {user ? (
                <>
                  <p className="text-xs text-white/75 tabular-nums">
                    আপনার ব্যালেন্স: {money(profile?.balance)}
                  </p>
                  <button
                    type="button"
                    disabled={buyBusy}
                    onClick={() => {
                      const bal = Number(profile?.balance) || 0;
                      if (bal < video.price) {
                        toast('ব্যালেন্স কম, আগে ডিপোজিট করুন');
                        onOpenWallet('dep');
                        return;
                      }
                      setShowBuyConfirm(true);
                    }}
                    className="brand-btn mt-1 min-w-[200px] cursor-pointer rounded-full px-5 py-2.5 text-sm font-bold"
                  >
                    {money(video.price)} দিয়ে আনলক করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWallet('dep')}
                    className="inline-flex min-w-[200px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                  >
                    <Wallet className="h-4 w-4 text-[#facc15]" /> ব্যালেন্স যোগ করুন
                  </button>
                </>
              ) : (
                <>
                  <p className="text-xs text-white/75">আনলক করতে লগইন করুন</p>
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="brand-btn mt-1 min-w-[200px] cursor-pointer rounded-full px-5 py-2.5 text-sm font-bold"
                  >
                    লগইন / অ্যাকাউন্ট
                  </button>
                </>
              )}
            </div>
          )}

          {phase === 'verify_ask' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 overflow-y-auto bg-[#0b0b0f]/80 p-5 text-center backdrop-blur-xs">
              <ShieldCheck className="h-11 w-11 text-[#f97316]" />
              <b className="text-lg text-white">
                {verifyCfg.title || 'ভিডিও চালু করতে ভেরিফাই করুন'}
              </b>
              {verifyStepsTotal > 1 && (
                <div className="text-xs font-bold text-[#facc15] tabular-nums">
                  ধাপ {bn(verifyStep + 1)} / {bn(verifyStepsTotal)}
                </div>
              )}
              <p className="max-w-sm text-xs text-white/75">
                বাটনে ক্লিক করলে স্পন্সর পেজ খুলবে, {bn(verifySeconds)} সেকেন্ড পর{' '}
                {verifyStep + 1 < verifyStepsTotal ? 'পরের ধাপ আসবে' : 'ভিডিও চালু হবে'}।
              </p>
              <button
                type="button"
                onClick={handleStartVerifyStep}
                className="brand-btn mt-1 min-w-[200px] cursor-pointer rounded-full px-5 py-2.5 text-sm font-bold"
              >
                {verifyCfg.label || 'ভেরিফাই করুন'}
              </button>
            </div>
          )}

          {phase === 'verify_wait' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0b0b0f]/80 p-5 text-center backdrop-blur-xs">
              <div className="text-5xl font-extrabold text-[#facc15] tabular-nums">
                {bn(verifyCountdown)}
              </div>
              <p className="text-sm text-white/80">স্পন্সর পেজ দেখুন, তারপর এখানে ফিরে আসুন...</p>
            </div>
          )}

          {phase === 'verify_done' && video && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0b0b0f]/80 p-5 text-center backdrop-blur-xs">
              <CheckCircle2 className="h-11 w-11 text-emerald-400" />
              <p className="text-base font-medium text-white">ভেরিফাই সম্পন্ন</p>
              <button
                type="button"
                onClick={() => enterPlayOrPreplay(video)}
                className="brand-btn inline-flex min-w-[190px] cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold"
              >
                <Play className="h-4 w-4 fill-current" /> ভিডিও চালান
              </button>
            </div>
          )}

          {phase === 'preplay' && video && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 overflow-y-auto bg-[#0b0b0f]/85 p-4 text-center backdrop-blur-xs">
              <div className="text-4xl font-extrabold text-[#facc15] tabular-nums">
                {preReady ? '✓' : bn(preCountdown)}
              </div>
              <p className="text-xs text-white/75">বিজ্ঞাপনের পর ভিডিও চালু হবে</p>
              <div className="max-h-[55%] w-full overflow-auto">
                <AdSlot ads={settings.ads} position="preplay" className="!my-1" />
              </div>
              <button
                type="button"
                disabled={!preReady}
                onClick={() => {
                  preDoneCache[video.id] = true;
                  startRealPlay(video);
                }}
                className="brand-btn inline-flex min-w-[190px] cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold"
              >
                <Play className="h-4 w-4 fill-current" /> ভিডিও চালান
              </button>
            </div>
          )}

          {phase === 'playing' && playUrl && (
            isImagePost ? (
              <img
                src={safeImageUrl(playUrl)}
                alt={video?.title || 'Image'}
                onContextMenu={(e) => e.preventDefault()}
                draggable={false}
                className="absolute inset-0 h-full w-full bg-black object-contain select-none"
              />
            ) : parsedEmbed && parsedEmbed.embed && parsedEmbed.p === 'direct' ? (
              <video
                src={parsedEmbed.embed}
                controls
                controlsList="nodownload"
                onContextMenu={(e) => e.preventDefault()}
                autoPlay
                playsInline
                className="absolute inset-0 h-full w-full bg-black"
              />
            ) : parsedEmbed && parsedEmbed.embed ? (
              <iframe
                src={parsedEmbed.embed}
                title={video?.title || 'Video player'}
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                allowFullScreen
                referrerPolicy="no-referrer-when-downgrade"
                className="absolute inset-0 h-full w-full border-0 bg-black"
              />
            ) : null
          )}
        </div>

        {/* Video details */}
        {video && (
          <div className="mt-4 rounded-2xl border border-[#eceef2] bg-white p-4 shadow-xs sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h1 className="text-xl font-extrabold text-[#111827] sm:text-2xl">
                  {video.title}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#6b7280] tabular-nums">
                  <span className={video.paid ? 'font-bold text-[#dc2626]' : 'font-bold text-[#059669]'}>
                    {video.paid ? `পেইড ${money(video.price)}` : 'ফ্রি'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{PLATFORM_LABEL[video.platform] || video.platform}</span>
                  {Boolean(video.views) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5 text-[#9ca3af]" /> {bn(video.views)} ভিউ
                      </span>
                    </>
                  )}
                </div>
              </div>

              {showDownloadBtn && (
                <button
                  type="button"
                  onClick={handleDownload}
                  className="orange-btn inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold"
                >
                  <Download className="h-4 w-4" />
                  <span>ডাউনলোড</span>
                </button>
              )}
            </div>

            {video.desc && (
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#4b5563]">
                {video.desc}
              </p>
            )}

            <AdSlot ads={settings.ads} isAdmin={isAdmin} position="player" />

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#f3f4f6] pt-4">
              <span className="mr-1 text-sm font-bold text-[#111827]">শেয়ার:</span>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-[#1877f2] px-3.5 py-1.5 text-xs font-bold text-white transition hover:brightness-110"
              >
                Facebook
              </a>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`${shareTitle} ${shareUrl}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-[#25d366] px-3.5 py-1.5 text-xs font-bold text-[#0a2a16] transition hover:brightness-110"
              >
                WhatsApp
              </a>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareTitle)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-[#229ed9] px-3.5 py-1.5 text-xs font-bold text-white transition hover:brightness-110"
              >
                Telegram
              </a>
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#d1d5db] bg-[#f9fafb] px-3.5 py-1.5 text-xs font-bold text-[#111827] transition hover:border-[#dc2626] hover:text-[#dc2626]"
              >
                <Copy className="h-3.5 w-3.5" /> Copy Link
              </button>
            </div>

            <AdSlot ads={settings.ads} isAdmin={isAdmin} position="bottom" />
          </div>
        )}
      </div>

      {showBuyConfirm && video && (
        <ConfirmModal
          title="ভিডিও আনলক"
          message={`${money(video.price)} কেটে এই ভিডিওটি আনলক করবেন?`}
          confirmLabel="হ্যাঁ, আনলক করুন"
          onConfirm={handleConfirmPurchase}
          onCancel={() => setShowBuyConfirm(false)}
        />
      )}

      {showAdModal && (
        <Modal title="বিজ্ঞাপন" onClose={() => setShowAdModal(false)}>
          <div className="p-2 text-center">
            <AdSlot
              ads={settings.ads}
              position={settings.ads?.preplay ? 'preplay' : settings.ads?.player ? 'player' : 'bottom'}
              className="!my-1"
            />
            <button
              type="button"
              onClick={() => setShowAdModal(false)}
              className="brand-btn mt-4 cursor-pointer rounded-full px-6 py-2 text-sm font-bold"
            >
              বন্ধ করুন
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
