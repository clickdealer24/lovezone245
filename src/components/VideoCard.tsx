import { useState } from 'react';
import {
  Cloud,
  Download,
  Eye,
  Film,
  Folder,
  Image as ImageIcon,
  Lock,
  Package,
  Play,
  Share2,
} from 'lucide-react';
import { bn, money, PLATFORM_LABEL, safeHttpUrl, safeImageUrl } from '../lib/utils';
import type { VideoItem, VideoPlatform } from '../types';

export const REEL_FALLBACK_IMAGE = '/src/assets/images/vidora_reel_placeholder_1798297381637.jpg';

export function PlatformIcon({
  platform,
  className = 'h-7 w-7',
}: {
  platform: VideoPlatform;
  className?: string;
}) {
  switch (platform) {
    case 'drive':
      return <Folder className={className} />;
    case 'facebook':
      return <Share2 className={className} />;
    case 'terabox':
      return <Package className={className} />;
    case 'mega':
      return <Cloud className={className} />;
    case 'image':
      return <ImageIcon className={className} />;
    case 'direct':
    default:
      return <Film className={className} />;
  }
}

interface VideoCardProps {
  video: VideoItem;
  index?: number;
  onOpen: (id: string) => void;
  onQuickDownload?: (video: VideoItem) => void;
}

export function VideoCard({ video, onOpen, onQuickDownload }: VideoCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const isImagePost = video.platform === 'image';
  const thumbSrc = safeImageUrl(
    video.thumb || video.thumbAuto || (isImagePost && !video.paid ? video.url : '')
  );
  const isPortrait = video.ratio === '9/16';
  const directVideoPreview =
    !isImagePost && !thumbSrc && !video.paid && video.platform === 'direct'
      ? safeHttpUrl(video.url)
      : '';
  const showReelBackdrop = !thumbSrc || imgFailed;
  const allowDownload = video.allowDownload !== false;
  const canQuickDownload = !video.paid && allowDownload && Boolean(onQuickDownload);

  return (
    <article className="store-card group flex flex-col overflow-hidden rounded-2xl p-2.5 sm:p-3">
      {/* Media Thumbnail */}
      <a
        href={`#v=${encodeURIComponent(video.id)}`}
        onClick={(e) => {
          e.preventDefault();
          onOpen(video.id);
        }}
        className={`relative block overflow-hidden rounded-xl bg-[#f3f4f6] ${
          isPortrait ? 'aspect-[9/14]' : 'aspect-[4/3]'
        }`}
      >
        {showReelBackdrop && !directVideoPreview && (
          <img
            src={REEL_FALLBACK_IMAGE}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover opacity-85 transition-transform duration-300 group-hover:scale-105"
          />
        )}

        {thumbSrc && !imgFailed && (
          <img
            src={thumbSrc}
            alt={video.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}

        {directVideoPreview && (
          <video
            muted
            playsInline
            preload="metadata"
            src={`${directVideoPreview}#t=0.8`}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}

        {/* Scrim for center icon legibility */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/15" />

        {/* Single Access/Price Marker matching reference red/green corner tag */}
        {video.paid ? (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#dc2626] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs tabular-nums">
            <Lock className="h-2.5 w-2.5" /> {money(video.price)}
          </span>
        ) : (
          <span className="absolute left-2 top-2 rounded-full bg-[#059669] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white shadow-xs">
            FREE
          </span>
        )}

        {/* Subtle Center Play/Photo Button */}
        <span
          className={`absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#dc2626] shadow-md transition duration-200 group-hover:scale-110 group-hover:bg-[#dc2626] group-hover:text-white ${
            isImagePost ? '' : 'pl-0.5'
          }`}
        >
          {isImagePost ? (
            <ImageIcon className="h-4.5 w-4.5" />
          ) : (
            <Play className="h-4.5 w-4.5 fill-current" />
          )}
        </span>
      </a>

      {/* Card Body */}
      <div className="mt-2.5 flex flex-1 flex-col">
        <a
          href={`#v=${encodeURIComponent(video.id)}`}
          onClick={(e) => {
            e.preventDefault();
            onOpen(video.id);
          }}
          className="line-clamp-2 min-h-[2.5rem] text-[14px] font-bold leading-snug text-[#111827] transition-colors hover:text-[#dc2626]"
        >
          {video.title}
        </a>

        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[#6b7280] tabular-nums">
          <span>{PLATFORM_LABEL[video.platform] || video.platform}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Eye className="h-3 w-3 text-[#9ca3af]" />
            {bn(video.views || 0)}
          </span>
        </div>

        <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
          {video.paid ? (
            <span className="text-[15px] font-extrabold text-[#dc2626]">{money(video.price)}</span>
          ) : (
            <span className="text-[14px] font-extrabold text-[#059669]">ফ্রি অ্যাক্সেস</span>
          )}
          <span className="text-[11px] text-[#9ca3af]">
            {allowDownload ? 'ডাউনলোড আছে' : 'শুধু দেখুন'}
          </span>
        </div>

        {/* Dual Action Buttons matching Image 1 */}
        <div
          className={`mt-auto grid gap-1.5 pt-3 ${
            canQuickDownload || video.paid ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          <button
            type="button"
            onClick={() => onOpen(video.id)}
            className="brand-btn inline-flex h-9 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs font-bold"
          >
            {isImagePost ? <ImageIcon className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
            <span>দেখুন</span>
          </button>

          {video.paid ? (
            <button
              type="button"
              onClick={() => onOpen(video.id)}
              className="orange-btn inline-flex h-9 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs font-bold"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>আনলক</span>
            </button>
          ) : canQuickDownload ? (
            <button
              type="button"
              onClick={() => onQuickDownload?.(video)}
              className="orange-btn inline-flex h-9 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs font-bold"
            >
              <Download className="h-3.5 w-3.5" />
              <span>ডাউনলোড</span>
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
