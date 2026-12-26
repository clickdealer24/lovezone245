import { useState, type FormEvent } from 'react';
import { ArrowRight, Download, Film, History, Image as ImageIcon } from 'lucide-react';
import { apiSaveVideo } from '../../lib/api';
import { parseVideo } from '../../lib/utils';
import type { VideoRatio } from '../../types';
import { useToast } from '../ToastProvider';
import { ImageUploadField } from './ImageUploadField';
import { VideoUploadField } from './VideoUploadField';

function makeId(): string {
  return `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

interface AdminVideosProps {
  onVideosChanged?: () => void;
  onViewHistory?: () => void;
}

export function AdminVideos({ onVideosChanged, onViewHistory }: AdminVideosProps) {
  const { toast } = useToast();

  // Form state
  const [mediaKind, setMediaKind] = useState<'video' | 'image'>('video');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [allowDownload, setAllowDownload] = useState(true);
  const [downloadUrl, setDownloadUrl] = useState('');
  const [storagePath, setStoragePath] = useState('');
  const [thumb, setThumb] = useState('');
  const [ratio, setRatio] = useState<VideoRatio>('16/9');
  const [type, setType] = useState<'free' | 'paid'>('free');
  const [price, setPrice] = useState('');
  const [desc, setDesc] = useState('');
  const [hidden, setHidden] = useState(false);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setTitle('');
    setUrl('');
    setAllowDownload(true);
    setDownloadUrl('');
    setStoragePath('');
    setThumb('');
    setRatio('16/9');
    setType('free');
    setPrice('');
    setDesc('');
    setHidden(false);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedUrl = mediaKind === 'image' ? url.trim() || thumb.trim() : url.trim();
    const isPaid = type === 'paid';
    const numericPrice = parseFloat(price) || 0;

    if (!title.trim()) {
      toast('টাইটেল লিখুন');
      return;
    }
    if (!trimmedUrl) {
      toast(
        mediaKind === 'image'
          ? 'একটি ছবি আপলোড করুন অথবা ছবির লিংক দিন'
          : 'ভিডিও আপলোড করুন অথবা একটি ভিডিও লিংক দিন'
      );
      return;
    }
    if (mediaKind === 'video' && /youtu\.be|youtube\.com/i.test(trimmedUrl)) {
      toast('YouTube লিংক সাপোর্টেড নয়। সরাসরি ভিডিও আপলোড বা Drive, Terabox, Facebook লিংক দিন');
      return;
    }
    if (isPaid && numericPrice <= 0) {
      toast('পেইড আইটেমের প্রাইস দিন');
      return;
    }

    const isImage = mediaKind === 'image';
    const info = isImage ? { p: 'image' as const, thumb: trimmedUrl } : parseVideo(trimmedUrl);
    const id = makeId();

    setSaving(true);
    try {
      await apiSaveVideo({
        id,
        title: title.trim(),
        url: trimmedUrl,
        allowDownload,
        downloadUrl: downloadUrl.trim(),
        storagePath: storagePath.trim(),
        platform: info.p,
        thumb: thumb.trim() || (isImage ? trimmedUrl : ''),
        thumbAuto: info.thumb || '',
        ratio,
        paid: isPaid,
        price: isPaid ? numericPrice : 0,
        desc: desc.trim(),
        hidden,
      });
      toast(
        isImage
          ? 'ছবি সেভ হয়েছে — হিস্টোরিতে যোগ হয়েছে'
          : 'ভিডিও সেভ হয়েছে — হিস্টোরিতে যোগ হয়েছে'
      );
      resetForm();
      onVideosChanged?.();
    } catch (err) {
      toast(`সমস্যা: ${err instanceof Error ? err.message : 'ব্যর্থ'}`);
    } finally {
      setSaving(false);
    }
  };

  const detectedPlatform =
    mediaKind === 'image' ? 'image' : url.trim() ? parseVideo(url).p : '';

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-extrabold text-white">ভিডিও ও ছবি</h2>
          <p className="mt-0.5 text-xs text-[#b9a7c9]">
            সরাসরি ভিডিও, ছবি ও থাম্বনেইল আপলোড করুন — সেভ করলে সরাসরি হিস্টোরিতে জমা হবে
          </p>
        </div>

        {onViewHistory && (
          <button
            type="button"
            onClick={onViewHistory}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/15"
          >
            <History className="h-4 w-4 text-[#facc15]" />
            <span>ভিডিও ও ছবি হিস্টোরি দেখুন</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="admin-card rounded-2xl p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-[#f5effa]">
            {mediaKind === 'image' ? 'নতুন ছবি আপলোড' : 'নতুন ভিডিও আপলোড'}
          </h3>

          {/* Video / Image switcher */}
          <div className="inline-flex rounded-xl border border-white/10 bg-black/30 p-1">
            <button
              type="button"
              onClick={() => setMediaKind('video')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                mediaKind === 'video' ? 'admin-btn' : 'text-[#b9a7c9] hover:text-white'
              }`}
            >
              <Film className="h-3.5 w-3.5" /> ভিডিও
            </button>
            <button
              type="button"
              onClick={() => setMediaKind('image')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                mediaKind === 'image' ? 'admin-btn' : 'text-[#b9a7c9] hover:text-white'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" /> সরাসরি ছবি
            </button>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block text-sm text-[#cbbbe0] md:col-span-2">
              টাইটেল
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2.5 outline-none"
              />
            </label>

            {mediaKind === 'video' ? (
              <>
                <div className="md:col-span-2">
                  <VideoUploadField
                    url={url}
                    storagePath={storagePath}
                    onUrlChange={setUrl}
                    onClearStorage={() => setStoragePath('')}
                    onUploaded={({ url: uploadedUrl, storagePath: uploadedPath }) => {
                      setUrl(uploadedUrl);
                      setStoragePath(uploadedPath);
                    }}
                    onMetaDetected={({ thumbUrl, ratio: detectedRatio }) => {
                      setRatio(detectedRatio);
                      if (thumbUrl) {
                        setThumb((prev) => (prev.trim() ? prev : thumbUrl));
                      }
                    }}
                  />
                </div>

                <div className="md:col-span-2">
                  <ImageUploadField
                    label="ভিডিও থাম্বনেইল (সরাসরি ছবি আপলোড বা লিংক — ঐচ্ছিক)"
                    value={thumb}
                    onChange={setThumb}
                    variant="thumb"
                    aspect={ratio}
                    hint="সরাসরি যেকোনো ছবি (PNG/JPG/WEBP/GIF/AVIF/BMP/HEIC) আপলোড বা ড্র্যাগ করে ছাড়ুন।"
                  />
                </div>
              </>
            ) : (
              <div className="md:col-span-2">
                <ImageUploadField
                  label="ছবি আপলোড করুন (সরাসরি যেকোনো ছবি বা লিংক)"
                  value={url}
                  onChange={(next) => {
                    setUrl(next);
                    setStoragePath(next.startsWith('/api/media/') ? next : '');
                    if (!thumb.trim() || thumb === url) {
                      setThumb(next);
                    }
                  }}
                  variant="banner"
                  aspect={ratio}
                  hint="সরাসরি PNG, JPG, WEBP, GIF, AVIF, BMP বা HEIC ছবি আপলোড করুন — গ্যালারিতে ফুল সাইজে দেখাবে।"
                />
              </div>
            )}

            {/* Download Control Box */}
            <div className="space-y-2.5 rounded-xl border border-white/10 bg-black/25 p-3.5 md:col-span-2">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-white">
                <input
                  type="checkbox"
                  checked={allowDownload}
                  onChange={(e) => setAllowDownload(e.target.checked)}
                  className="h-4.5 w-4.5 accent-[#a855f7]"
                />
                <Download className="h-4 w-4 text-[#facc15]" />
                ডাউনলোড অপশন চালু রাখুন
              </label>
              <p className="text-[11px] text-[#b9a7c9]">
                {allowDownload
                  ? 'টিক দেওয়া আছে — ডাউনলোড বাটন দেখাবে এবং ক্লিক করলে শুধু বিজ্ঞাপন/লিংক খুলবে (কোনো ফাইল ডাউনলোড হবে না)।'
                  : 'টিক তুলে দেওয়া আছে — ডাউনলোড বাটন লুকানো থাকবে।'}
              </p>

              <label className="block text-xs text-[#cbbbe0]">
                ডাউনলোড বাটনের কাস্টম অ্যাড লিংক (ঐচ্ছিক — খালি রাখলে সেটিংসের অ্যাড লিংকগুলো খুলবে)
                <input
                  type="text"
                  disabled={!allowDownload}
                  placeholder="https://..."
                  value={downloadUrl}
                  onChange={(e) => setDownloadUrl(e.target.value)}
                  className="admin-input mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none disabled:opacity-45"
                />
              </label>
            </div>

            <label className="block text-sm text-[#cbbbe0]">
              ফরম্যাট (সাইটের কোন ট্যাবে দেখাবে)
              <select
                value={ratio}
                onChange={(e) => setRatio(e.target.value as VideoRatio)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2.5 outline-none"
              >
                <option value="16/9" className="bg-[#241630]">
                  ল্যান্ডস্কেপ (১৬:৯)
                </option>
                <option value="9/16" className="bg-[#241630]">
                  পোর্ট্রেট / শর্টস (৯:১৬)
                </option>
              </select>
            </label>

            <label className="block text-sm text-[#cbbbe0]">
              ধরন
              <select
                value={type}
                onChange={(e) => setType(e.target.value as 'free' | 'paid')}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2.5 outline-none"
              >
                <option value="free" className="bg-[#241630]">
                  ফ্রি
                </option>
                <option value="paid" className="bg-[#241630]">
                  পেইড (লক করা)
                </option>
              </select>
            </label>

            {type === 'paid' && (
              <label className="block text-sm text-[#cbbbe0]">
                প্রাইস (টাকা)
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="admin-input mt-1 w-full rounded-xl px-3 py-2.5 outline-none tabular-nums"
                />
              </label>
            )}
          </div>

          <label className="block text-sm text-[#cbbbe0]">
            বর্ণনা (ঐচ্ছিক)
            <textarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              rows={2}
              className="admin-input mt-1 w-full rounded-xl px-3 py-2.5 outline-none"
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-white">
            <input
              type="checkbox"
              checked={hidden}
              onChange={(e) => setHidden(e.target.checked)}
              className="h-4 w-4 accent-[#a855f7]"
            />
            সাইটে লুকিয়ে রাখুন (Hidden)
          </label>

          {detectedPlatform && (
            <p className="text-xs text-[#b9a7c9]">
              শনাক্তকৃত ধরন: {detectedPlatform === 'image' ? 'ছবি' : detectedPlatform}
            </p>
          )}

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="admin-btn cursor-pointer rounded-xl px-6 py-2.5 text-sm font-bold disabled:opacity-60"
            >
              {saving ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
