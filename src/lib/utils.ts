import type { Timestamp } from 'firebase/firestore';
import type { VideoPlatform } from '../types';

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

export function bn(n: number | string | null | undefined): string {
  return String(n ?? 0).replace(/\d/g, (d) => BN_DIGITS.charAt(Number(d)));
}

export function money(n: number | null | undefined): string {
  const val = Math.round((Number(n) || 0) * 100) / 100;
  return '৳' + bn(val);
}

export function fdate(ts?: Timestamp | null): string {
  try {
    const d = ts && typeof ts.toDate === 'function' ? ts.toDate() : new Date();
    return d.toLocaleString('bn-BD', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

const SAFE_LOCAL_MEDIA_RE = /^\/api\/media\/(images|videos)\/[A-Za-z0-9._-]+$/;

export function safeHttpUrl(url?: string | null): string {
  const raw = String(url ?? '').trim();
  if (!raw) return '';
  if (SAFE_LOCAL_MEDIA_RE.test(raw)) {
    return raw;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

const SAFE_RASTER_DATA_URI =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function safeImageUrl(url?: string | null): string {
  const raw = String(url ?? '').trim();
  if (!raw) return '';
  if (SAFE_LOCAL_MEDIA_RE.test(raw)) {
    return raw;
  }
  if (SAFE_RASTER_DATA_URI.test(raw)) {
    return raw;
  }
  return safeHttpUrl(raw);
}

const ALLOWED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/avif',
  'image/heic',
  'image/heif',
  'image/tiff',
]);

export interface CompressOptions {
  maxWidth: number;
  maxHeight: number;
  maxBytes: number;
  preferPng?: boolean;
}

export async function compressImageToDataUrl(
  file: File,
  options: CompressOptions
): Promise<string> {
  if (!ALLOWED_IMAGE_MIME.has(file.type.toLowerCase())) {
    throw new Error('শুধু PNG, JPG, WEBP বা GIF ছবি আপলোড করুন');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('ছবির সাইজ ১৫ MB-এর কম হতে হবে');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ছবি পড়া যায়নি'));
    reader.readAsDataURL(file);
  });

  // Preserve small animated GIFs directly if already under limit
  if (file.type === 'image/gif' && rawDataUrl.length <= options.maxBytes) {
    return rawDataUrl;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('ছবিটি লোড করা যায়নি'));
    el.src = rawDataUrl;
  });

  let scale = Math.min(1, options.maxWidth / img.width, options.maxHeight / img.height);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ব্রাউজার ইমেজ প্রসেসিং সাপোর্ট করে না');

  const mime = options.preferPng ? 'image/webp' : 'image/jpeg';
  let result = '';

  for (let pass = 0; pass < 6; pass++) {
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    if (!options.preferPng) {
      ctx.fillStyle = '#0c0a09';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);

    const qualities = options.preferPng ? [0.9, 0.8, 0.68, 0.55] : [0.84, 0.72, 0.58, 0.45];
    for (const q of qualities) {
      result = canvas.toDataURL(mime, q);
      if (result.length <= options.maxBytes && SAFE_RASTER_DATA_URI.test(result)) {
        return result;
      }
    }
    if (options.preferPng) {
      // Fallback check for browsers where toDataURL('image/webp') outputs PNG
      const pngTry = canvas.toDataURL('image/png');
      if (pngTry.length <= options.maxBytes && SAFE_RASTER_DATA_URI.test(pngTry)) {
        return pngTry;
      }
    }
    scale *= 0.78;
  }

  throw new Error('ছবিটি অনেক বড়। অনুগ্রহ করে ছোট আকারের ছবি দিন');
}

export interface ParsedVideo {
  p: VideoPlatform;
  embed: string;
  thumb: string;
}

export function parseVideo(u: string): ParsedVideo {
  const url = String(u || '').trim();
  let m: RegExpMatchArray | null = null;

  if (/youtu\.be|youtube\.com/i.test(url)) {
    let ytId = '';
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    if (match && match[2].length === 11) {
      ytId = match[2];
    }
    if (ytId) {
      return {
        p: 'youtube',
        embed: `https://www.youtube.com/embed/${ytId}?autoplay=1&mute=0`,
        thumb: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
      };
    }
  }

  if (/drive\.google\.com/i.test(url)) {
    m = url.match(/\/d\/([\w-]+)/) || url.match(/[?&]id=([\w-]+)/);
    if (m) {
      return {
        p: 'drive',
        embed: `https://drive.google.com/file/d/${m[1]}/preview`,
        thumb: `https://drive.google.com/thumbnail?id=${m[1]}&sz=w640`,
      };
    }
  }

  if (/facebook\.com|fb\.watch|fb\.com/i.test(url)) {
    return {
      p: 'facebook',
      embed: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&t=0`,
      thumb: '',
    };
  }

  if (/mega\.(nz|io|co\.nz)/i.test(url)) {
    m =
      url.match(/mega\.(?:nz|io|co\.nz)\/(?:file|embed)\/([\w-]+)#([\w-]+)/i) ||
      url.match(/mega\.(?:nz|io|co\.nz)\/(?:embed)?#!([\w-]+)!([\w-]+)/i);
    if (m) {
      return {
        p: 'mega',
        embed: `https://mega.nz/embed/${m[1]}#${m[2]}`,
        thumb: '',
      };
    }
  }

  if (/tera|1024tera|freeterabox|4funbox|mirrobox|nephobox|momerybox/i.test(url)) {
    m = url.match(/\/s\/1?([\w-]+)/) || url.match(/surl=([\w-]+)/);
    if (m) {
      return {
        p: 'terabox',
        embed: `https://www.terabox.com/sharing/embed?surl=${m[1]}&autoplay=true&mute=false`,
        thumb: '',
      };
    }
  }

  if (
    SAFE_LOCAL_MEDIA_RE.test(url) ||
    /firebasestorage\.googleapis\.com|\.firebasestorage\.app/i.test(url) ||
    /\.(mp4|webm|mov|m4v|m3u8|mkv|avi)(\?|#|$)/i.test(url)
  ) {
    return { p: 'direct', embed: safeHttpUrl(url), thumb: '' };
  }

  return { p: 'other', embed: safeHttpUrl(url), thumb: '' };
}

export async function captureVideoThumbnailAndRatio(
  file: File
): Promise<{ thumbDataUrl: string; ratio: '16/9' | '9/16' }> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let finished = false;
    const finish = (thumbDataUrl: string, ratio: '16/9' | '9/16') => {
      if (finished) return;
      finished = true;
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute('src');
      video.load();
      resolve({ thumbDataUrl, ratio });
    };

    const timer = window.setTimeout(() => finish('', '16/9'), 5000);

    video.onloadedmetadata = () => {
      const detectedRatio: '16/9' | '9/16' =
        video.videoHeight > video.videoWidth ? '9/16' : '16/9';
      try {
        video.currentTime = Math.min(0.8, Math.max(0.1, (video.duration || 1) * 0.1));
      } catch {
        window.clearTimeout(timer);
        finish('', detectedRatio);
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timer);
      const detectedRatio: '16/9' | '9/16' =
        video.videoHeight > video.videoWidth ? '9/16' : '16/9';
      try {
        if (!video.videoWidth || !video.videoHeight) {
          finish('', detectedRatio);
          return;
        }
        const scale = Math.min(1, 960 / video.videoWidth, 960 / video.videoHeight);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish('', detectedRatio);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        finish(SAFE_RASTER_DATA_URI.test(dataUrl) ? dataUrl : '', detectedRatio);
      } catch {
        finish('', detectedRatio);
      }
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      finish('', '16/9');
    };

    video.src = objectUrl;
  });
}

let adLinkCursor = 0;

export function getDownloadAdUrl(
  settings: { verify?: { urls?: string; url?: string }; ads?: { global?: string } },
  customDownloadUrl?: string,
  sourceUrl?: string
): string {
  const cleanSource = String(sourceUrl || '').trim();
  const custom = safeHttpUrl(customDownloadUrl);
  if (
    custom &&
    !SAFE_LOCAL_MEDIA_RE.test(custom) &&
    custom !== cleanSource &&
    !/\.(mp4|webm|mov|m4v|m3u8|mkv|avi|png|jpe?g|webp|gif)(\?|#|$)/i.test(custom)
  ) {
    return custom;
  }

  const candidates: string[] = [];
  const rawList = [
    String(settings.verify?.urls || ''),
    String(settings.verify?.url || ''),
    String(settings.ads?.global || ''),
  ];
  for (const chunk of rawList) {
    for (const line of chunk.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.includes('<')) continue;
      const safe = safeHttpUrl(trimmed);
      if (safe && !SAFE_LOCAL_MEDIA_RE.test(safe) && !candidates.includes(safe)) {
        candidates.push(safe);
      }
    }
  }
  if (candidates.length === 0) return '';
  const picked = candidates[adLinkCursor % candidates.length];
  adLinkCursor += 1;
  return picked;
}

export interface DownloadInfo {
  url: string;
  direct: boolean;
  label: string;
}

export function getDownloadUrl(sourceUrl: string, customDownloadUrl?: string): DownloadInfo | null {
  const custom = safeHttpUrl(customDownloadUrl);
  if (custom) {
    const isLocal = SAFE_LOCAL_MEDIA_RE.test(custom);
    const isDirectFile =
      isLocal ||
      /\.(mp4|webm|mov|m4v|m3u8|mkv|avi|zip|rar|pdf|mp3)(\?|#|$)/i.test(custom) ||
      /firebasestorage\.googleapis\.com|\.firebasestorage\.app|uc\?export=download/i.test(custom);
    return {
      url: custom,
      direct: isDirectFile,
      label: 'ডাউনলোড করুন',
    };
  }

  const raw = String(sourceUrl || '').trim();
  const safe = safeHttpUrl(raw);
  if (!safe) return null;

  if (SAFE_LOCAL_MEDIA_RE.test(raw)) {
    return {
      url: raw,
      direct: true,
      label: 'ডাউনলোড করুন',
    };
  }

  if (/drive\.google\.com/i.test(raw)) {
    const m = raw.match(/\/d\/([\w-]+)/) || raw.match(/[?&]id=([\w-]+)/);
    if (m) {
      return {
        url: `https://drive.google.com/uc?export=download&id=${m[1]}`,
        direct: true,
        label: 'ডাউনলোড করুন (Drive)',
      };
    }
  }

  if (/mega\.(nz|io|co\.nz)/i.test(raw)) {
    const m =
      raw.match(/mega\.(?:nz|io|co\.nz)\/(?:file|embed)\/([\w-]+)#([\w-]+)/i) ||
      raw.match(/mega\.(?:nz|io|co\.nz)\/(?:embed)?#!([\w-]+)!([\w-]+)/i);
    if (m) {
      return {
        url: `https://mega.nz/file/${m[1]}#${m[2]}`,
        direct: false,
        label: 'ডাউনলোড করুন (Mega)',
      };
    }
    return { url: safe, direct: false, label: 'ডাউনলোড করুন (Mega)' };
  }

  if (/tera|1024tera|freeterabox|4funbox|mirrobox|nephobox|momerybox/i.test(raw)) {
    return { url: safe, direct: false, label: 'ডাউনলোড করুন (Terabox)' };
  }

  if (/facebook\.com|fb\.watch|fb\.com/i.test(raw)) {
    return { url: safe, direct: false, label: 'মূল ভিডিও খুলুন (Facebook)' };
  }

  if (
    /firebasestorage\.googleapis\.com|\.firebasestorage\.app/i.test(raw) ||
    /\.(mp4|webm|mov|m4v|m3u8|mkv|avi)(\?|#|$)/i.test(raw)
  ) {
    return { url: safe, direct: true, label: 'ডাউনলোড করুন' };
  }

  return { url: safe, direct: false, label: 'ফাইল ডাউনলোড করুন' };
}

export function sanitizeFilename(name: string): string {
  const cleaned = String(name || 'video')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || 'video';
}

export const PLATFORM_LABEL: Record<VideoPlatform, string> = {
  drive: 'Drive',
  facebook: 'Facebook',
  terabox: 'Terabox',
  mega: 'Mega',
  direct: 'Direct',
  other: 'Video',
  youtube: 'YouTube',
  image: 'ছবি',
};

export const STATUS_LABEL: Record<string, string> = {
  pending: 'অপেক্ষমাণ',
  approved: 'সফল',
  paid: 'পাঠানো হয়েছে',
  rejected: 'বাতিল',
  bought: 'কেনা',
};

export function getAuthErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (/wrong-password|invalid-credential|user-not-found/.test(code)) return 'ইমেইল বা পাসওয়ার্ড ভুল';
  if (/email-already/.test(code)) return 'এই ইমেইল আগে থেকেই আছে';
  if (/weak-password/.test(code)) return 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষর দিন';
  if (/invalid-email/.test(code)) return 'ইমেইল ঠিক নয়';
  if (/popup/.test(code)) return 'পপআপ বন্ধ হয়েছে, আবার চেষ্টা করুন';
  if (/operation-not-allowed/.test(code)) return 'Firebase Console-এ এই লগইন পদ্ধতি চালু নেই';
  if (/unauthorized-domain/.test(code)) return 'Firebase Console-এ এই ডোমেইনটি Authorized Domains-এ যোগ করুন';
  return `সমস্যা হয়েছে: ${code || 'আবার চেষ্টা করুন'}`;
}

export function adblockCheck(cb: (blocked: boolean) => void): void {
  const bait = document.createElement('div');
  bait.className = 'adsbox ad-banner ads advert pub_300x250 text-ad textAd banner_ad';
  bait.style.cssText = 'position:absolute;left:-9999px;top:-9999px;width:10px;height:10px';
  bait.innerHTML = '&nbsp;';
  document.body.appendChild(bait);

  window.setTimeout(() => {
    const cs = window.getComputedStyle(bait);
    const blockedByDom =
      !bait.offsetHeight || cs.display === 'none' || cs.visibility === 'hidden';
    bait.remove();
    if (blockedByDom) {
      cb(true);
      return;
    }
    if (navigator.onLine === false || typeof window.fetch !== 'function') {
      cb(false);
      return;
    }
    fetch('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js', {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-store',
    })
      .then(() => cb(false))
      .catch(() => cb(true));
  }, 250);
}

export function getNested<T = unknown>(obj: Record<string, unknown>, path: string): T | undefined {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object') {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj) as T | undefined;
}

export function setNested(obj: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.');
  let cur: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (!cur[key] || typeof cur[key] !== 'object') {
      cur[key] = {};
    }
    cur = cur[key] as Record<string, unknown>;
  }
  cur[parts[parts.length - 1]] = value;
}
