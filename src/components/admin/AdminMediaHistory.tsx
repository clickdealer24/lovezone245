import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import {
  apiDeleteVideo,
  apiGetAdminVideos,
  apiPatchVideo,
  apiSaveVideo,
} from '../../lib/api';
import { bn, money, parseVideo, safeImageUrl } from '../../lib/utils';
import type { VideoItem, VideoRatio } from '../../types';
import { ConfirmModal } from '../ConfirmModal';
import { Modal } from '../Modal';
import { useToast } from '../ToastProvider';
import { ImageUploadField } from './ImageUploadField';
import { VideoUploadField } from './VideoUploadField';

type HistoryFilter = 'all' | 'video' | 'shorts' | 'image' | 'hidden';

interface AdminMediaHistoryProps {
  onVideosChanged?: () => void;
}

function formatCreatedAt(val: VideoItem['createdAt']): string {
  if (!val) return '';
  try {
    let d: Date;
    if (typeof val === 'number') {
      d = new Date(val);
    } else if (typeof val === 'object' && typeof val.toDate === 'function') {
      d = val.toDate();
    } else {
      return '';
    }
    return d.toLocaleString('bn-BD', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function AdminMediaHistory({ onVideosChanged }: AdminMediaHistoryProps) {
  const { toast } = useToast();
  const [items, setItems] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<VideoItem | null>(null);

  // Edit modal state
  const [editTarget, setEditTarget] = useState<VideoItem | null>(null);
  const [mediaKind, setMediaKind] = useState<'video' | 'image'>('video');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [storagePath, setStoragePath] = useState('');
  const [thumb, setThumb] = useState('');
  const [ratio, setRatio] = useState<VideoRatio>('16/9');
  const [type, setType] = useState<'free' | 'paid'>('free');
  const [price, setPrice] = useState('');
  const [allowDownload, setAllowDownload] = useState(true);
  const [downloadUrl, setDownloadUrl] = useState('');
  const [desc, setDesc] = useState('');
  const [hidden, setHidden] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadHistory = useCallback(async () => {
    setError('');
    try {
      const list = await apiGetAdminVideos();
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'লোড ব্যর্থ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const counts = useMemo(() => {
    let video = 0;
    let shorts = 0;
    let image = 0;
    let hiddenCount = 0;
    for (const v of items) {
      if (v.hidden) hiddenCount++;
      if (v.platform === 'image') image++;
      else if (v.ratio === '9/16') shorts++;
      else video++;
    }
    return { all: items.length, video, shorts, image, hidden: hiddenCount };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((v) => {
      if (filter === 'image' && v.platform !== 'image') return false;
      if (filter === 'shorts' && (v.platform === 'image' || v.ratio !== '9/16')) return false;
      if (filter === 'video' && (v.platform === 'image' || v.ratio === '9/16')) return false;
      if (filter === 'hidden' && !v.hidden) return false;
      if (q && !String(v.title || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, filter, search]);

  const openEdit = (v: VideoItem) => {
    setEditTarget(v);
    setMediaKind(v.platform === 'image' ? 'image' : 'video');
    setTitle(v.title || '');
    setUrl(v.url || '');
    setStoragePath(v.storagePath || '');
    setThumb(v.thumb || '');
    setRatio(v.ratio || '16/9');
    setType(v.paid ? 'paid' : 'free');
    setPrice(v.price ? String(v.price) : '');
    setAllowDownload(v.allowDownload !== false);
    setDownloadUrl(v.downloadUrl || '');
    setDesc(v.desc || '');
    setHidden(Boolean(v.hidden));
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const trimmedUrl = mediaKind === 'image' ? url.trim() || thumb.trim() : url.trim();
    const isPaid = type === 'paid';
    const numericPrice = parseFloat(price) || 0;

    if (!title.trim()) {
      toast('টাইটেল লিখুন');
      return;
    }
    if (!trimmedUrl) {
      toast(mediaKind === 'image' ? 'ছবি বা লিংক দিন' : 'ভিডিও বা লিংক দিন');
      return;
    }
    if (isPaid && numericPrice <= 0) {
      toast('পেইড আইটেমের প্রাইস দিন');
      return;
    }

    const isImage = mediaKind === 'image';
    const info = isImage ? { p: 'image' as const, thumb: trimmedUrl } : parseVideo(trimmedUrl);

    setSaving(true);
    try {
      await apiSaveVideo({
        id: editTarget.id,
        title: title.trim(),
        url: trimmedUrl,
        allowDownload,
        downloadUrl: downloadUrl.trim(),
        storagePath: storagePath.trim(),
        platform: info.p,
        thumb: thumb.trim() || (isImage ? trimmedUrl : ''),
        thumbAuto: info.thumb || editTarget.thumbAuto || '',
        ratio,
        paid: isPaid,
        price: isPaid ? numericPrice : 0,
        desc: desc.trim(),
        hidden,
      });
      toast('আপডেট সেভ হয়েছে');
      setEditTarget(null);
      await loadHistory();
      onVideosChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'আপডেট ব্যর্থ');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleHide = async (v: VideoItem) => {
    try {
      await apiPatchVideo(v.id, { hidden: !v.hidden });
      toast(v.hidden ? 'আবার সাইটে দেখানো হচ্ছে' : 'সাইট থেকে লুকানো হয়েছে');
      await loadHistory();
      onVideosChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'আপডেট ব্যর্থ');
    }
  };

  const handleToggleDownload = async (v: VideoItem) => {
    const next = v.allowDownload === false;
    try {
      await apiPatchVideo(v.id, { allowDownload: next });
      toast(next ? 'ডাউনলোড বাটন চালু হয়েছে' : 'ডাউনলোড বাটন লুকানো হয়েছে');
      await loadHistory();
      onVideosChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'আপডেট ব্যর্থ');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    try {
      await apiDeleteVideo(id);
      toast('স্থায়ীভাবে মুছে ফেলা হয়েছে');
      await loadHistory();
      onVideosChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'মুছতে ব্যর্থ');
    }
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-serif text-2xl font-extrabold text-white">
            ভিডিও ও ছবি হিস্টোরি
          </h2>
          <p className="mt-0.5 text-xs text-[#b9a7c9]">
            আপলোড করা সব ভিডিও, শর্টস ও ছবি এক জায়গায় দেখুন, এডিট ও ডিলিট করুন
          </p>
        </div>
        <span className="rounded-full border border-white/12 bg-white/6 px-3.5 py-1 text-xs font-bold text-[#facc15] tabular-nums">
          মোট {bn(counts.all)}টি আইটেম
        </span>
      </div>

      {/* Quick Count Tiles */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { label: 'পূর্ণ ভিডিও', val: counts.video, bg: 'bg-[#e11d48]' },
          { label: 'শর্টস ভিডিও', val: counts.shorts, bg: 'bg-[#2563eb]' },
          { label: 'ছবি গ্যালারি', val: counts.image, bg: 'bg-[#059669]' },
          { label: 'লুকানো', val: counts.hidden, bg: 'bg-[#6b7280]' },
        ].map((tile) => (
          <div key={tile.label} className={`${tile.bg} rounded-xl px-4 py-3 text-white shadow-sm`}>
            <div className="text-2xl font-extrabold tabular-nums">{bn(tile.val)}</div>
            <div className="text-xs font-semibold text-white/90">{tile.label}</div>
          </div>
        ))}
      </div>

      {/* Search + Filter Pills */}
      <div className="admin-card mb-4 space-y-3 rounded-2xl p-3.5">
        <label className="flex items-center gap-2 rounded-xl border border-white/12 bg-black/35 px-3.5 py-2 focus-within:border-[#c084fc]">
          <Search className="h-4 w-4 shrink-0 text-[#b9a7c9]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="টাইটেল দিয়ে ভিডিও বা ছবি খুঁজুন..."
            className="w-full bg-transparent text-sm text-white placeholder-[#b9a7c9]/70 outline-none"
          />
        </label>

        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
          {(
            [
              ['all', 'সব', counts.all],
              ['video', 'ভিডিও', counts.video],
              ['shorts', 'শর্টস', counts.shorts],
              ['image', 'ছবি', counts.image],
              ['hidden', 'লুকানো', counts.hidden],
            ] as const
          ).map(([key, label, cnt]) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition tabular-nums ${
                  active
                    ? 'admin-nav-active text-white'
                    : 'border border-white/12 bg-white/5 text-[#d8cae8] hover:bg-white/12'
                }`}
              >
                <span>{label}</span>
                <span className={active ? 'text-white/90' : 'text-[#b9a7c9]'}>{bn(cnt)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* History List */}
      {loading ? (
        <p className="text-sm text-[#b9a7c9]">লোড হচ্ছে...</p>
      ) : error ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-4 text-sm text-rose-200">
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border-dashed px-6 py-12 text-center text-sm text-[#b9a7c9]">
          কোনো ভিডিও বা ছবি পাওয়া যায়নি
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((v) => {
            const isImg = v.platform === 'image';
            const dlEnabled = v.allowDownload !== false;
            const thumbSrc = safeImageUrl(v.thumb || v.thumbAuto || (isImg ? v.url : ''));
            const dateStr = formatCreatedAt(v.createdAt);
            return (
              <div
                key={v.id}
                className="admin-card flex flex-wrap items-center gap-3 rounded-xl p-3"
              >
                {thumbSrc ? (
                  <img
                    src={thumbSrc}
                    alt={v.title}
                    referrerPolicy="no-referrer"
                    className="h-[60px] w-[104px] shrink-0 rounded-lg bg-black object-cover"
                  />
                ) : (
                  <div className="flex h-[60px] w-[104px] shrink-0 items-center justify-center rounded-lg bg-black/60 text-[#c084fc]">
                    {isImg ? <ImageIcon className="h-5 w-5" /> : <Film className="h-5 w-5" />}
                  </div>
                )}

                <div className="min-w-[180px] flex-1">
                  <div className="truncate text-sm font-bold text-white">
                    {v.title}{' '}
                    {v.hidden ? (
                      <span className="ml-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#d8cae8]">
                        লুকানো
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#b9a7c9] tabular-nums">
                    <span>{isImg ? 'ছবি' : v.ratio === '9/16' ? 'শর্টস ৯:১৬' : 'ভিডিও ১৬:৯'}</span>
                    <span aria-hidden="true">·</span>
                    <span className={v.paid ? 'font-bold text-[#facc15]' : 'font-bold text-emerald-400'}>
                      {v.paid ? `পেইড ${money(v.price)}` : 'FREE'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={dlEnabled ? 'text-emerald-300' : 'text-rose-300'}>
                      {dlEnabled ? 'DL চালু' : 'DL বন্ধ'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{bn(v.views || 0)} ভিউ</span>
                    {dateStr && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{dateStr}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggleDownload(v)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                      dlEnabled
                        ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200 hover:border-emerald-400'
                        : 'border-rose-500/40 bg-rose-500/12 text-rose-200 hover:border-rose-400'
                    }`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    {dlEnabled ? 'DL চালু' : 'DL বন্ধ'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(v)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/15"
                  >
                    <Pencil className="h-3.5 w-3.5" /> এডিট
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleHide(v)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/6 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/12"
                  >
                    {v.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    {v.hidden ? 'দেখান' : 'লুকান'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(v)}
                    aria-label="মুছে ফেলুন"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#e14141] px-2.5 py-1.5 text-xs font-bold text-white hover:brightness-110"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> ডিলিট
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Edit Modal */}
      {editTarget && (
        <Modal
          theme="dark"
          big
          title={`এডিট: ${editTarget.title}`}
          onClose={() => setEditTarget(null)}
        >
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <label className="block text-sm text-[#cbbbe0]">
              টাইটেল
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none"
              />
            </label>

            {mediaKind === 'video' ? (
              <>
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
                <ImageUploadField
                  label="থাম্বনেইল ছবি"
                  value={thumb}
                  onChange={setThumb}
                  variant="thumb"
                  aspect={ratio}
                />
              </>
            ) : (
              <ImageUploadField
                label="ছবি"
                value={url}
                onChange={(next) => {
                  setUrl(next);
                  setStoragePath(next.startsWith('/api/media/') ? next : '');
                  setThumb(next);
                }}
                variant="banner"
                aspect={ratio}
              />
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm text-[#cbbbe0]">
                ফরম্যাট
                <select
                  value={ratio}
                  onChange={(e) => setRatio(e.target.value as VideoRatio)}
                  className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none"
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
                  className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none"
                >
                  <option value="free" className="bg-[#241630]">
                    ফ্রি
                  </option>
                  <option value="paid" className="bg-[#241630]">
                    পেইড (লক করা)
                  </option>
                </select>
              </label>
            </div>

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
                  className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none tabular-nums"
                />
              </label>
            )}

            <label className="flex cursor-pointer items-center gap-2 text-sm text-white">
              <input
                type="checkbox"
                checked={allowDownload}
                onChange={(e) => setAllowDownload(e.target.checked)}
                className="h-4 w-4 accent-[#a855f7]"
              />
              ডাউনলোড বাটন দেখান (ক্লিক করলে অ্যাড খুলবে)
            </label>

            <label className="block text-xs text-[#cbbbe0]">
              কাস্টম অ্যাড লিংক (ঐচ্ছিক)
              <input
                type="text"
                disabled={!allowDownload}
                placeholder="https://..."
                value={downloadUrl}
                onChange={(e) => setDownloadUrl(e.target.value)}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none disabled:opacity-45"
              />
            </label>

            <label className="block text-sm text-[#cbbbe0]">
              বর্ণনা
              <textarea
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                rows={2}
                className="admin-input mt-1 w-full rounded-xl px-3 py-2 outline-none"
              />
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-sm text-white">
              <input
                type="checkbox"
                checked={hidden}
                onChange={(e) => setHidden(e.target.checked)}
                className="h-4 w-4 accent-[#a855f7]"
              />
              সাইটে লুকিয়ে রাখুন (Hidden)
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="cursor-pointer rounded-xl border border-white/15 bg-white/6 px-4 py-2 text-sm font-medium text-white hover:bg-white/12"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={saving}
                className="admin-btn cursor-pointer rounded-xl px-5 py-2 text-sm font-bold disabled:opacity-60"
              >
                {saving ? 'সেভ হচ্ছে...' : 'পরিবর্তন সেভ করুন'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmModal
          theme="dark"
          title="মুছে ফেলুন"
          message={`"${deleteTarget.title}" স্থায়ীভাবে মুছে ফেলবেন?`}
          confirmLabel="মুছে ফেলুন"
          danger
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
