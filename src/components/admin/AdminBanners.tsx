import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Images,
  Link2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { apiGetSettings, apiSaveSettings } from '../../lib/api';
import { bn, safeImageUrl } from '../../lib/utils';
import type { HeroBannerItem, SiteSettings } from '../../types';
import { useToast } from '../ToastProvider';
import { ImageUploadField } from './ImageUploadField';

const MAX_BANNERS = 6;

interface AdminBannersProps {
  onSettingsSaved: (updated: SiteSettings) => void;
}

function makeBannerId(): string {
  return `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function AdminBanners({ onSettingsSaved }: AdminBannersProps) {
  const { toast } = useToast();
  const [banners, setBanners] = useState<HeroBannerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const settings = await apiGetSettings();
      const list = Array.isArray(settings.heroBanners)
        ? settings.heroBanners.map((b) => ({
            id: b.id || makeBannerId(),
            image: b.image || '',
            title: b.title || '',
            link: b.link || '',
          }))
        : [];
      setBanners(list);
      setDirty(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ব্যানার লোড করা যায়নি');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = () => {
    if (banners.length >= MAX_BANNERS) {
      toast(`সর্বোচ্চ ${bn(MAX_BANNERS)}টি ব্যানার যোগ করা যাবে`);
      return;
    }
    setBanners((prev) => [
      ...prev,
      { id: makeBannerId(), image: '', title: '', link: '' },
    ]);
    setDirty(true);
  };

  const handleUpdate = (id: string, patch: Partial<HeroBannerItem>) => {
    setBanners((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
    setDirty(true);
  };

  const handleDelete = (id: string) => {
    setBanners((prev) => prev.filter((item) => item.id !== id));
    setDirty(true);
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= banners.length) return;
    setBanners((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
    setDirty(true);
  };

  const handleSave = async () => {
    const clean = banners
      .map((b) => ({
        id: b.id || makeBannerId(),
        image: String(b.image || '').trim(),
        title: String(b.title || '').trim(),
        link: String(b.link || '').trim(),
      }))
      .filter((b) => Boolean(b.image));

    setSaving(true);
    setErrorMsg('');
    try {
      const merged = await apiSaveSettings({ heroBanners: clean });
      const savedList = Array.isArray(merged.heroBanners) ? merged.heroBanners : [];
      setBanners(
        savedList.map((b) => ({
          id: b.id || makeBannerId(),
          image: b.image || '',
          title: b.title || '',
          link: b.link || '',
        }))
      );
      onSettingsSaved(merged);
      setDirty(false);
      setLastSavedAt(
        new Date().toLocaleTimeString('bn-BD', { hour: 'numeric', minute: '2-digit' })
      );
      toast('হিরো ব্যানার স্লাইডার সেভ হয়েছে');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'সেভ ব্যর্থ';
      setErrorMsg(msg);
      toast(msg);
    } finally {
      setSaving(false);
    }
  };

  const previewItems = banners.filter((b) => Boolean(safeImageUrl(b.image)));

  if (loading) {
    return <p className="text-sm text-[#b9a7c9]">লোড হচ্ছে...</p>;
  }

  return (
    <div className="pb-24">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-extrabold text-white">
            হিরো ব্যানার (স্লাইডার)
          </h2>
          <p className="mt-0.5 text-xs text-[#b9a7c9]">
            ওয়েবসাইটের হোমপেজের ডান পাশের বক্সে ৪ থেকে ৫টি (সর্বোচ্চ {bn(MAX_BANNERS)}টি) ব্যানার ছবি দিন — ছবিগুলো বাম থেকে ডানে স্বয়ংক্রিয়ভাবে স্লাইড করবে।
          </p>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          disabled={banners.length >= MAX_BANNERS}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#facc15] px-4 py-2.5 text-sm font-extrabold text-[#1a1306] shadow-md transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-55"
        >
          <Plus className="h-4 w-4" /> নতুন ব্যানার যোগ করুন
        </button>
      </div>

      {errorMsg && (
        <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/15 p-4 text-sm text-rose-200">
          সমস্যা: {errorMsg}
        </div>
      )}

      {/* Active Strip Preview */}
      {previewItems.length > 0 && (
        <div className="admin-card mb-4 rounded-2xl p-4">
          <div className="mb-2.5 flex items-center justify-between text-xs text-[#b9a7c9]">
            <span className="font-semibold text-white">
              সক্রিয় স্লাইড ক্রম ({bn(previewItems.length)} / {bn(MAX_BANNERS)})
            </span>
            <span>বাম → ডান অটো স্লাইড</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
            {previewItems.map((b, i) => (
              <div
                key={b.id}
                className="relative aspect-video overflow-hidden rounded-lg border border-white/15 bg-[#150c1d]"
              >
                <img
                  src={safeImageUrl(b.image)}
                  alt={b.title || `ব্যানার ${i + 1}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <span className="absolute left-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-[#facc15] tabular-nums">
                  {bn(i + 1)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Banner List Editor */}
      {banners.length === 0 ? (
        <div className="admin-card flex flex-col items-center justify-center rounded-2xl border-dashed px-6 py-14 text-center">
          <Images className="h-10 w-10 text-[#c084fc]/70" />
          <p className="mt-3 text-base font-bold text-white">এখনো কোনো ব্যানার যোগ করা হয়নি</p>
          <p className="mt-1 max-w-md text-xs text-[#b9a7c9]">
            উপরের <span className="font-semibold text-[#facc15]">+ নতুন ব্যানার যোগ করুন</span> বাটনে ক্লিক করে সরাসরি ৪ থেকে ৫টি ছবি আপলোড করুন। খালি থাকলে ডিফল্ট ফিচার্ড ভিডিও কার্ডটি দেখাবে।
          </p>
          <button
            type="button"
            onClick={handleAdd}
            className="mt-5 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#facc15] px-5 py-2.5 text-sm font-extrabold text-[#1a1306] transition hover:brightness-105"
          >
            <Plus className="h-4 w-4" /> প্রথম ব্যানার যোগ করুন
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {banners.map((banner, idx) => (
            <div key={banner.id} className="admin-card rounded-2xl p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-white">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#facc15] text-xs font-extrabold text-[#1a1306] tabular-nums">
                    {bn(idx + 1)}
                  </span>
                  ব্যানার #{bn(idx + 1)}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    aria-label="উপরে নিন"
                    title="উপরে নিন"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/6 text-[#d8cae8] transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === banners.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    aria-label="নিচে নিন"
                    title="নিচে নিন"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/6 text-[#d8cae8] transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(banner.id)}
                    aria-label="ব্যানার মুছুন"
                    title="ব্যানার মুছুন"
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/12 px-2.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> মুছুন
                  </button>
                </div>
              </div>

              <ImageUploadField
                label="ব্যানার ছবি (১৬:৯ হলে সবচেয়ে সুন্দর দেখাবে)"
                value={banner.image}
                onChange={(next) => handleUpdate(banner.id, { image: next })}
                variant="banner"
                hint="সরাসরি ছবি আপলোড করুন অথবা https:// ছবির লিংক পেস্ট করুন।"
              />

              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <label className="block text-sm text-[#cbbbe0]">
                  ক্যাপশন / টাইটেল (ঐচ্ছিক)
                  <input
                    type="text"
                    value={banner.title || ''}
                    placeholder="যেমন: নতুন এক্সক্লুসিভ সংগ্রহ"
                    onChange={(e) => handleUpdate(banner.id, { title: e.target.value })}
                    className="admin-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  />
                </label>

                <label className="block text-sm text-[#cbbbe0]">
                  ক্লিক লিংক (ঐচ্ছিক — #v=ID বা https://...)
                  <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/12 bg-[rgba(15,8,22,0.55)] px-3 focus-within:border-[#c084fc]">
                    <Link2 className="h-4 w-4 shrink-0 text-[#c084fc]" />
                    <input
                      type="text"
                      value={banner.link || ''}
                      placeholder="#v=video_id অথবা https://..."
                      onChange={(e) => handleUpdate(banner.id, { link: e.target.value })}
                      className="w-full bg-transparent py-2.5 text-sm text-[#f5effa] placeholder-[#b9a7c9]/60 outline-none"
                    />
                  </div>
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Sticky Save Bar */}
      <div className="sticky bottom-3 z-20 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#241630]/95 px-4 py-3 shadow-[0_14px_40px_rgba(0,0,0,0.55)] backdrop-blur-md">
        <div className="text-xs">
          {errorMsg ? (
            <span className="font-semibold text-rose-300">{errorMsg}</span>
          ) : dirty ? (
            <span className="font-semibold text-[#facc15]">অসংরক্ষিত পরিবর্তন আছে — সেভ করুন</span>
          ) : lastSavedAt ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" /> সর্বশেষ সেভ: {lastSavedAt}
            </span>
          ) : (
            <span className="text-[#b9a7c9]">
              স্লাইডারে মোট {bn(previewItems.length)}টি ছবি দেখাচ্ছে
            </span>
          )}
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="admin-btn inline-flex cursor-pointer items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? 'সেভ হচ্ছে...' : 'ব্যানার সেভ করুন'}
        </button>
      </div>
    </div>
  );
}
