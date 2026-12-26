import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { CheckCircle2, ImagePlus, Link2, Loader2, Upload, X } from 'lucide-react';
import { uploadMediaFile } from '../../lib/api';
import { bn, compressImageToDataUrl, safeImageUrl } from '../../lib/utils';
import { useToast } from '../ToastProvider';

type UploadVariant = 'logo' | 'thumb' | 'banner';

interface ImageUploadFieldProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
  variant: UploadVariant;
  hint?: string;
  aspect?: '16/9' | '9/16';
}

const VARIANT_CONFIG: Record<
  UploadVariant,
  { maxWidth: number; maxHeight: number; maxBytes: number; preferPng: boolean }
> = {
  logo: { maxWidth: 640, maxHeight: 220, maxBytes: 500_000, preferPng: true },
  thumb: { maxWidth: 1280, maxHeight: 1280, maxBytes: 800_000, preferPng: false },
  banner: { maxWidth: 1600, maxHeight: 900, maxBytes: 900_000, preferPng: false },
};

export function ImageUploadField({
  label,
  value,
  onChange,
  variant,
  hint,
  aspect = '16/9',
}: ImageUploadFieldProps) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);

  const previewSrc = safeImageUrl(value);
  const isLocalFile = previewSrc.startsWith('/api/media/images/');
  const isDataUri = previewSrc.startsWith('data:');

  const processFile = async (file: File | null | undefined) => {
    if (!file) return;
    const lowerType = file.type.toLowerCase();
    const isSvg = lowerType === 'image/svg+xml' || /\.svg$/i.test(file.name);
    const isValidExt = /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif|tiff?)$/i.test(file.name);
    const isValidMime =
      [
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
      ].includes(lowerType) || (lowerType === '' && isValidExt);

    if (isSvg || (!isValidMime && !isValidExt)) {
      toast('অনুগ্রহ করে একটি সঠিক ছবি (PNG, JPG, WEBP, GIF, AVIF, BMP, HEIC) আপলোড করুন');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast('ছবির সাইজ ১৫ MB-এর কম হতে হবে');
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      // Upload raw file directly to our Express server
      let uploadBlob: Blob = file;
      let uploadName = file.name;

      // Optimize very large non-GIF photos slightly for fast loading
      if (file.type !== 'image/gif' && file.size > 2 * 1024 * 1024) {
        try {
          const dataUrl = await compressImageToDataUrl(file, VARIANT_CONFIG[variant]);
          const res = await fetch(dataUrl);
          uploadBlob = await res.blob();
          uploadName = file.name.replace(/\.[^.]+$/, '') + (VARIANT_CONFIG[variant].preferPng ? '.webp' : '.jpg');
        } catch {
          // Fall back to uploading original file directly
        }
      }

      const { promise } = uploadMediaFile(uploadBlob, 'images', uploadName, (pct) => {
        setProgress(pct);
      });
      const result = await promise;
      onChange(result.url);
      toast('ছবি সফলভাবে আপলোড হয়েছে');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'ছবি আপলোড ব্যর্থ');
    } finally {
      setUploading(false);
      setProgress(0);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    void processFile(e.target.files?.[0]);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void processFile(e.dataTransfer.files?.[0]);
  };

  const previewBoxClass =
    variant === 'logo'
      ? 'h-16 min-w-[140px] max-w-[220px] p-2'
      : variant === 'thumb' && aspect === '9/16'
      ? 'h-28 w-[72px]'
      : 'h-20 w-36';

  return (
    <div className="space-y-2 text-sm text-[#cbbbe0]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>{label}</span>
        {isLocalFile && !uploading && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> সার্ভারে আপলোডকৃত
          </span>
        )}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col gap-3 rounded-xl border border-dashed p-3 transition sm:flex-row sm:items-center ${
          dragging
            ? 'border-[#c084fc] bg-[#a855f7]/15'
            : 'border-white/18 bg-black/25'
        }`}
      >
        {/* Preview box */}
        <div
          className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-[#150c1d] ${previewBoxClass}`}
        >
          {previewSrc ? (
            <>
              <img
                src={previewSrc}
                alt={label}
                referrerPolicy="no-referrer"
                className={
                  variant === 'logo'
                    ? 'max-h-full max-w-full object-contain'
                    : 'h-full w-full object-cover'
                }
              />
              <button
                type="button"
                aria-label="ছবি সরান"
                onClick={() => onChange('')}
                className="absolute right-1 top-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/75 text-white transition hover:bg-[#e14141]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <ImagePlus className="h-6 w-6 text-[#c084fc]/60" />
          )}
        </div>

        {/* Upload controls */}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif,image/heic,image/heif,image/tiff"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="admin-btn inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold disabled:opacity-60"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> আপলোড হচ্ছে {bn(progress)}%
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" /> ছবি আপলোড করুন
                </>
              )}
            </button>
            {value && !uploading && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/6 px-2.5 py-2 text-xs text-[#cbbbe0] hover:border-rose-400/50 hover:text-rose-200"
              >
                মুছে ফেলুন
              </button>
            )}
          </div>

          <label className="flex items-center gap-2 rounded-lg border border-white/12 bg-black/35 px-2.5 py-1.5 text-xs focus-within:border-[#c084fc]">
            <Link2 className="h-3.5 w-3.5 shrink-0 text-[#c084fc]" />
            <input
              type="text"
              placeholder="অথবা সরাসরি ছবির লিংক পেস্ট করুন (https://...)"
              value={isDataUri ? '' : value}
              onChange={(e) => onChange(e.target.value)}
              className="w-full bg-transparent text-white placeholder-[#b9a7c9]/70 outline-none"
            />
          </label>

          {hint && <p className="text-[11px] text-[#b9a7c9]">{hint}</p>}
        </div>
      </div>
    </div>
  );
}
