import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { CheckCircle2, Film, Link2, Loader2, Upload, X } from 'lucide-react';
import { uploadMediaFile, type UploadController } from '../../lib/api';
import { bn, captureVideoThumbnailAndRatio } from '../../lib/utils';
import { useToast } from '../ToastProvider';

interface VideoUploadFieldProps {
  url: string;
  onUrlChange: (nextUrl: string) => void;
  onUploaded: (payload: { url: string; storagePath: string }) => void;
  onClearStorage?: () => void;
  onMetaDetected?: (meta: { thumbUrl: string; ratio: '16/9' | '9/16' }) => void;
  storagePath?: string;
}

function formatMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return bn(mb < 10 ? mb.toFixed(1) : Math.round(mb)) + ' MB';
}

export function VideoUploadField({
  url,
  onUrlChange,
  onUploaded,
  onClearStorage,
  onMetaDetected,
  storagePath,
}: VideoUploadFieldProps) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const ctrlRef = useRef<UploadController | null>(null);

  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [bytesInfo, setBytesInfo] = useState('');
  const [uploadError, setUploadError] = useState('');

  const handleFile = async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|m4v|mkv|avi)$/i.test(file.name)) {
      toast('শুধু ভিডিও ফাইল (MP4, WEBM, MOV, MKV) নির্বাচন করুন');
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      toast('ভিডিও ফাইলের সাইজ সর্বোচ্চ ৫০০ MB হতে পারবে');
      return;
    }

    setUploadError('');
    setUploading(true);
    setProgress(0);
    setBytesInfo(`০ MB / ${formatMb(file.size)}`);

    // Start capturing thumbnail + orientation in parallel with uploading video
    const metaTask = onMetaDetected
      ? captureVideoThumbnailAndRatio(file).then(async ({ thumbDataUrl, ratio }) => {
          let uploadedThumbUrl = '';
          if (thumbDataUrl) {
            try {
              const res = await fetch(thumbDataUrl);
              const blob = await res.blob();
              const thumbUpload = uploadMediaFile(blob, 'images', 'auto_thumb.jpg');
              const done = await thumbUpload.promise;
              uploadedThumbUrl = done.url;
            } catch {
              uploadedThumbUrl = thumbDataUrl;
            }
          }
          onMetaDetected({ thumbUrl: uploadedThumbUrl, ratio });
        })
      : Promise.resolve();

    const ctrl = uploadMediaFile(file, 'videos', file.name, (pct, loaded, total) => {
      setProgress(pct);
      setBytesInfo(`${formatMb(loaded)} / ${formatMb(total)}`);
    });
    ctrlRef.current = ctrl;

    try {
      const result = await ctrl.promise;
      await metaTask.catch(() => {});
      onUploaded({ url: result.url, storagePath: result.storagePath });
      toast('ভিডিও সফলভাবে আপলোড হয়েছে — এখন সেভ করুন');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ভিডিও আপলোড ব্যর্থ হয়েছে';
      if (msg === 'ABORTED') {
        toast('ভিডিও আপলোড বাতিল করা হয়েছে');
      } else {
        setUploadError(msg);
        toast(msg);
      }
    } finally {
      ctrlRef.current = null;
      setUploading(false);
      setProgress(0);
      setBytesInfo('');
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleCancel = () => {
    ctrlRef.current?.cancel();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFile(e.target.files?.[0]);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void handleFile(e.dataTransfer.files?.[0]);
  };

  const isLocalVideo = Boolean(
    (storagePath && storagePath.startsWith('/api/media/videos/')) ||
      url.startsWith('/api/media/videos/')
  );

  return (
    <div className="space-y-2 text-sm text-[#cbbbe0]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>ভিডিও ফাইল আপলোড বা লিংক (MP4 / WEBM / MOV / Drive / Mega / Terabox)</span>
        {isLocalVideo && !uploading && (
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
        className={`rounded-xl border border-dashed p-3.5 transition ${
          dragging
            ? 'border-[#c084fc] bg-[#a855f7]/15'
            : 'border-white/18 bg-black/25'
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#150c1d] text-[#c084fc]">
            {uploading ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <Film className="h-6 w-6" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={inputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/x-matroska,video/*"
                onChange={handleFileChange}
                className="hidden"
              />
              {!uploading ? (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="admin-btn inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold"
                >
                  <Upload className="h-3.5 w-3.5" /> সরাসরি ভিডিও আপলোড করুন
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#e14141] px-3 py-2 text-xs font-bold text-white hover:brightness-110"
                >
                  <X className="h-3.5 w-3.5" /> আপলোড বাতিল করুন
                </button>
              )}

              {url && !uploading && (
                <button
                  type="button"
                  onClick={() => {
                    onUrlChange('');
                    onClearStorage?.();
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/6 px-2.5 py-2 text-xs text-[#cbbbe0] hover:border-rose-400/50 hover:text-rose-200"
                >
                  মুছে ফেলুন
                </button>
              )}
            </div>

            {uploading && (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#ec4899] via-[#a855f7] to-[#7c3aed] transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#facc15] tabular-nums">
                  <span>আপলোড হচ্ছে: {bn(progress)}%</span>
                  <span>{bytesInfo}</span>
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 rounded-lg border border-white/12 bg-black/35 px-2.5 py-1.5 text-xs focus-within:border-[#c084fc]">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-[#c084fc]" />
              <input
                type="text"
                placeholder="অথবা ভিডিও লিংক পেস্ট করুন (https://...)"
                value={url}
                onChange={(e) => {
                  onUrlChange(e.target.value);
                  if (storagePath) onClearStorage?.();
                }}
                className="w-full bg-transparent text-white placeholder-[#b9a7c9]/70 outline-none"
              />
            </label>
            <p className="text-[11px] text-[#b9a7c9]">
              YouTube, Facebook, Google Drive, Terabox বা সরাসরি ভিডিও লিংক পেস্ট করুন। YouTube লিংক দিলে স্বয়ংক্রিয়ভাবে থাম্বনেইল সেট হয়ে যাবে।
            </p>
          </div>
        </div>

        {uploadError && (
          <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
            {uploadError}
          </div>
        )}
      </div>
    </div>
  );
}
