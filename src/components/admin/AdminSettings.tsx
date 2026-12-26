import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { apiGetSettings, apiSaveSettings } from '../../lib/api';
import { getNested, setNested } from '../../lib/utils';
import type { SiteSettings } from '../../types';
import { useToast } from '../ToastProvider';
import { ImageUploadField } from './ImageUploadField';

type FieldType = 'text' | 'number' | 'check' | 'select' | 'area' | 'image';

interface FieldDef {
  path: string;
  label: string;
  type: FieldType;
  variant?: 'logo' | 'thumb' | 'banner';
  hint?: string;
  options?: Array<[string, string]>;
}

const SETTING_GROUPS: Array<{ id: string; title: string; fields: FieldDef[] }> = [
  {
    id: 'site',
    title: 'সাইট',
    fields: [
      {
        path: 'logo',
        label: 'ওয়েবসাইট লোগো (সরাসরি ছবি আপলোড বা লিংক — ঐচ্ছিক)',
        type: 'image',
        variant: 'logo',
        hint: 'PNG, JPG, WEBP বা GIF ছবি সরাসরি আপলোড করুন।',
      },
      {
        path: 'heroBg',
        label: 'হিরো ব্যাকগ্রাউন্ড ছবি (ঐচ্ছিক)',
        type: 'image',
        variant: 'banner',
        hint: 'খালি রাখলে ডিফল্ট লাল-সাদা ব্যাকগ্রাউন্ড দেখাবে। ডান পাশের স্লাইডার ব্যানারগুলো "হিরো ব্যানার" মেনু থেকে যোগ করুন।',
      },
      { path: 'heroTitle', label: 'হিরো টাইটেল', type: 'text' },
      { path: 'heroText', label: 'হিরো বর্ণনা', type: 'text' },
      { path: 'announce', label: 'ঘোষণা (উপরে দেখাবে, ঐচ্ছিক)', type: 'text' },
      { path: 'facebook', label: 'Facebook লিংক', type: 'text' },
      { path: 'telegram', label: 'Telegram লিংক', type: 'text' },
      { path: 'youtube', label: 'YouTube লিংক', type: 'text' },
      { path: 'whatsapp', label: 'WhatsApp নম্বর (দেশের কোড সহ)', type: 'text' },
    ],
  },
  {
    id: 'payment',
    title: 'পেমেন্ট',
    fields: [
      { path: 'payment.bkash', label: 'bKash নম্বর', type: 'text' },
      { path: 'payment.nagad', label: 'Nagad নম্বর', type: 'text' },
      { path: 'payment.minDeposit', label: 'ন্যূনতম ডিপোজিট', type: 'number' },
      { path: 'payment.minWithdraw', label: 'ন্যূনতম উইথড্র', type: 'number' },
    ],
  },
  {
    id: 'verify',
    title: 'ভিডিও চালুর আগের ভেরিফাই',
    fields: [
      { path: 'verify.enabled', label: 'ভেরিফাই চালু', type: 'check' },
      {
        path: 'verify.urls',
        label:
          'ভেরিফাই লিংক (প্রতি লাইনে একটি; একাধিক দিলে ঘুরিয়ে ঘুরিয়ে দেখাবে — Monetag/Adsterra Direct Link ইত্যাদি)',
        type: 'area',
      },
      { path: 'verify.steps', label: 'কয়টি ধাপ (১–৫)', type: 'number' },
      { path: 'verify.seconds', label: 'প্রতি ধাপে অপেক্ষার সময় (সেকেন্ড)', type: 'number' },
      {
        path: 'verify.mode',
        label: 'কখন ভেরিফাই দেখাবে',
        type: 'select',
        options: [
          ['video', 'প্রতি ভিডিওতে'],
          ['session', 'প্রতি সেশনে একবার'],
          ['hour', '১ ঘণ্টায় একবার'],
        ],
      },
      { path: 'verify.skipPaid', label: 'পেইড ভিডিও কিনলে ভেরিফাই বাদ', type: 'check' },
      { path: 'verify.title', label: 'ভেরিফাই বক্সের লেখা', type: 'text' },
      { path: 'verify.label', label: 'বাটনের লেখা', type: 'text' },
    ],
  },
  {
    id: 'adblock',
    title: 'অ্যাড ব্লকার ডিটেক্ট',
    fields: [
      {
        path: 'adblock.enabled',
        label: 'অ্যাড ব্লকার ডিটেক্ট চালু ("সব বিজ্ঞাপন চালু" থাকতে হবে)',
        type: 'check',
      },
      {
        path: 'adblock.mode',
        label: 'আচরণ',
        type: 'select',
        options: [
          ['warn', 'শুধু সতর্কবার্তা (বন্ধ করা যাবে)'],
          ['block', 'সাইট ব্লক (অ্যাড ব্লকার বন্ধ না করলে ঢুকতে দেবে না)'],
        ],
      },
      { path: 'adblock.title', label: 'টাইটেল', type: 'text' },
      { path: 'adblock.text', label: 'মেসেজ', type: 'text' },
    ],
  },
  {
    id: 'ads',
    title: 'বিজ্ঞাপন',
    fields: [
      { path: 'ads.enabled', label: 'সব বিজ্ঞাপন চালু', type: 'check' },
      { path: 'ads.feedEvery', label: 'কয়টি ভিডিও পর পর ফিড অ্যাড', type: 'number' },
      {
        path: 'ads.global',
        label: 'Global (সব পেজে একবার লোড — Popunder / Social Bar / Push কোড)',
        type: 'area',
      },
      { path: 'ads.hero', label: 'Hero (সাইটের একদম উপরে, হেডারের নিচে)', type: 'area' },
      { path: 'ads.top', label: 'Top (হোমপেজে হিরোর নিচে)', type: 'area' },
      { path: 'ads.feed', label: 'Feed (ভিডিওর মাঝে)', type: 'area' },
      { path: 'ads.playerTop', label: 'Player Top (ভিডিওর উপরে)', type: 'area' },
      { path: 'ads.player', label: 'Player (প্লেয়ারের নিচে)', type: 'area' },
      {
        path: 'ads.preplay',
        label: 'Pre-play (ভিডিও চালুর আগে, প্লেয়ারের ভেতরে)',
        type: 'area',
      },
      {
        path: 'ads.preplaySeconds',
        label: 'Pre-play অপেক্ষার সময় (সেকেন্ড)',
        type: 'number',
      },
      { path: 'ads.bottom', label: 'Bottom (পেজের নিচে)', type: 'area' },
      { path: 'ads.sticky', label: 'Sticky (নিচে ভাসমান)', type: 'area' },
    ],
  },
];

interface AdminSettingsProps {
  onSettingsSaved: (updated: SiteSettings) => void;
  adminUid?: string;
}

function normalizeFieldValue(field: FieldDef, rawVal: unknown): unknown {
  if (field.type === 'check') {
    return Boolean(rawVal);
  }
  if (field.type === 'number') {
    const num = parseFloat(String(rawVal ?? ''));
    if (!Number.isFinite(num)) return 0;
    if (field.path === 'verify.steps') return Math.max(1, Math.min(5, Math.round(num)));
    if (
      field.path === 'verify.seconds' ||
      field.path === 'ads.preplaySeconds' ||
      field.path === 'ads.feedEvery'
    ) {
      return Math.max(1, Math.round(num));
    }
    return Math.max(0, num);
  }
  return String(rawVal ?? '').trim();
}

export function AdminSettings({ onSettingsSaved }: AdminSettingsProps) {
  const { toast } = useToast();
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const raw = (await apiGetSettings()) as Record<string, unknown>;
      const map: Record<string, unknown> = {
        siteName: getNested(raw, 'siteName') ?? '',
      };
      SETTING_GROUPS.forEach((g) => {
        g.fields.forEach((f) => {
          map[f.path] = getNested(raw, f.path);
        });
      });
      if (map['verify.urls'] === undefined) map['verify.urls'] = getNested(raw, 'verify.url') || '';
      if (map['verify.steps'] === undefined) map['verify.steps'] = 1;
      if (map['verify.mode'] === undefined) map['verify.mode'] = 'video';
      if (map['verify.skipPaid'] === undefined) map['verify.skipPaid'] = true;
      if (map['adblock.mode'] === undefined) map['adblock.mode'] = 'warn';
      if (map['ads.preplaySeconds'] === undefined) map['ads.preplaySeconds'] = 5;
      if (map['verify.seconds'] === undefined) map['verify.seconds'] = 5;
      if (map['verify.enabled'] === undefined) map['verify.enabled'] = false;
      if (map['verify.label'] === undefined) map['verify.label'] = 'ভেরিফাই করুন';
      setValues(map);
      setDirty(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'সেটিংস লোড করা যায়নি');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateField = (path: string, val: unknown) => {
    setValues((prev) => ({ ...prev, [path]: val }));
    setDirty(true);
  };

  const persistPayload = async (
    key: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setSavingKey(key);
    setErrorMsg('');
    try {
      const merged = await apiSaveSettings(payload as SiteSettings);
      onSettingsSaved(merged);
      setDirty(false);
      setLastSavedAt(
        new Date().toLocaleTimeString('bn-BD', { hour: 'numeric', minute: '2-digit' })
      );
      toast(successMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'সেভ ব্যর্থ';
      setErrorMsg(msg);
      toast(msg);
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveSiteName = async () => {
    const cleanName = String(values['siteName'] ?? '').trim();
    if (!cleanName) {
      toast('ওয়েবসাইটের একটি নাম লিখুন');
      return;
    }
    await persistPayload('siteName', { siteName: cleanName }, 'ওয়েবসাইটের নাম আপডেট হয়েছে');
  };

  const handleSaveGroup = async (groupId: string) => {
    const group = SETTING_GROUPS.find((g) => g.id === groupId);
    if (!group) return;
    const out: Record<string, unknown> = {};
    group.fields.forEach((f) => {
      setNested(out, f.path, normalizeFieldValue(f, values[f.path]));
    });
    if (group.id === 'verify') {
      setNested(out, 'verify.url', '');
    }
    await persistPayload(group.id, out, `${group.title} সেটিংস সেভ হয়েছে`);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const out: Record<string, unknown> = {
      siteName: String(values['siteName'] ?? '').trim(),
    };
    SETTING_GROUPS.forEach((g) => {
      g.fields.forEach((f) => {
        setNested(out, f.path, normalizeFieldValue(f, values[f.path]));
      });
    });
    setNested(out, 'verify.url', '');
    await persistPayload('all', out, 'সব সেটিংস সেভ হয়েছে');
  };

  if (loading) {
    return <p className="text-sm text-[#b9a7c9]">লোড হচ্ছে...</p>;
  }

  const isBusy = savingKey !== null;

  return (
    <div className="pb-24">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-serif text-2xl font-extrabold text-white">সাইট সেটিংস</h2>
          <p className="mt-0.5 text-xs text-[#b9a7c9]">
            ওয়েবসাইটের নাম, লোগো, ব্যানার, পেমেন্ট ও বিজ্ঞাপন নিয়ন্ত্রণ করুন
          </p>
        </div>
        {lastSavedAt && !dirty && !errorMsg && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> সর্বশেষ সেভ: {lastSavedAt}
          </span>
        )}
      </div>

      {errorMsg && (
        <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/15 p-4 text-sm text-rose-200">
          সমস্যা: {errorMsg}
        </div>
      )}

      {/* Quick Website Name Card */}
      <div className="admin-card mb-4 rounded-2xl p-4 sm:p-5">
        <h3 className="mb-1 text-lg font-bold text-[#facc15]">
          ওয়েবসাইটের নাম
        </h3>
        <p className="mb-3 text-xs text-[#b9a7c9]">
          এখান থেকে যেকোনো সময় সাইটের নাম পরিবর্তন করুন — হেডার, ফুটার, ব্রাউজার ট্যাব ও অ্যাডমিন প্যানেলে সাথে সাথে বদলে যাবে।
        </p>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <input
            type="text"
            value={String(values['siteName'] ?? '')}
            placeholder="যেমন: Love♡Zone"
            onChange={(e) => updateField('siteName', e.target.value)}
            className="admin-input flex-1 rounded-xl px-3.5 py-2.5 text-sm outline-none"
          />
          <button
            type="button"
            disabled={isBusy}
            onClick={handleSaveSiteName}
            className="shrink-0 cursor-pointer rounded-xl bg-[#facc15] px-5 py-2.5 text-sm font-extrabold text-[#1a1306] transition hover:brightness-105 disabled:opacity-60"
          >
            {savingKey === 'siteName' ? 'সেভ হচ্ছে...' : 'নাম সেভ করুন'}
          </button>
        </div>
      </div>

      <form id="admin-settings-form" onSubmit={handleSubmit} className="space-y-4">
        {SETTING_GROUPS.map((group) => {
          const hasArea = group.fields.some((f) => f.type === 'area');
          return (
            <div
              key={group.id}
              className="admin-card rounded-2xl p-4 sm:p-5"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <h3 className="text-lg font-bold text-white">
                  {group.title}
                </h3>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleSaveGroup(group.id)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/15 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingKey === group.id ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
                </button>
              </div>

              <div className={hasArea ? 'space-y-3' : 'grid gap-3 md:grid-cols-2'}>
                {group.fields.map((f) => {
                  const val = values[f.path];
                  if (f.type === 'image') {
                    return (
                      <div key={f.path} className={hasArea ? '' : 'md:col-span-2'}>
                        <ImageUploadField
                          label={f.label}
                          value={String(val ?? '')}
                          onChange={(next) => updateField(f.path, next)}
                          variant={f.variant || 'thumb'}
                          hint={f.hint}
                        />
                      </div>
                    );
                  }
                  if (f.type === 'check') {
                    return (
                      <label
                        key={f.path}
                        className="flex cursor-pointer items-center gap-2.5 pt-2 text-sm text-white"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) => updateField(f.path, e.target.checked)}
                          className="h-4 w-4 accent-[#a855f7]"
                        />
                        {f.label}
                      </label>
                    );
                  }
                  if (f.type === 'select') {
                    return (
                      <label key={f.path} className="block text-sm text-[#cbbbe0]">
                        {f.label}
                        <select
                          value={String(val ?? '')}
                          onChange={(e) => updateField(f.path, e.target.value)}
                          className="admin-input mt-1 w-full rounded-xl px-3 py-2.5 outline-none"
                        >
                          {f.options?.map(([optVal, optLabel]) => (
                            <option key={optVal} value={optVal} className="bg-[#241630]">
                              {optLabel}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  }
                  if (f.type === 'area') {
                    return (
                      <label key={f.path} className="block text-sm text-[#cbbbe0]">
                        {f.label}
                        <textarea
                          rows={3}
                          placeholder={
                            f.path === 'verify.urls'
                              ? 'প্রতি লাইনে একটি লিংক পেস্ট করুন'
                              : 'অ্যাড কোড (script / html) এখানে পেস্ট করুন'
                          }
                          value={String(val ?? '')}
                          onChange={(e) => updateField(f.path, e.target.value)}
                          className="admin-input mt-1 w-full rounded-xl px-3 py-2.5 font-mono text-sm outline-none"
                        />
                      </label>
                    );
                  }
                  return (
                    <label key={f.path} className="block text-sm text-[#cbbbe0]">
                      {f.label}
                      <input
                        type={f.type === 'number' ? 'number' : 'text'}
                        value={val == null ? '' : String(val)}
                        onChange={(e) => updateField(f.path, e.target.value)}
                        className="admin-input mt-1 w-full rounded-xl px-3 py-2.5 outline-none"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Sticky Bottom Save Bar */}
        <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#241630]/95 px-4 py-3 shadow-[0_14px_40px_rgba(0,0,0,0.55)] backdrop-blur-md">
          <div className="text-xs">
            {errorMsg ? (
              <span className="font-semibold text-rose-300">{errorMsg}</span>
            ) : dirty ? (
              <span className="font-semibold text-[#facc15]">অসংরক্ষিত পরিবর্তন আছে</span>
            ) : lastSavedAt ? (
              <span className="text-emerald-300">সব পরিবর্তন সেভ হয়েছে ({lastSavedAt})</span>
            ) : (
              <span className="text-[#b9a7c9]">সব সেটিংস একসাথে সেভ করুন</span>
            )}
          </div>
          <button
            type="submit"
            disabled={isBusy}
            className="admin-btn inline-flex cursor-pointer items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {savingKey === 'all' ? 'সেভ হচ্ছে...' : 'সব সেটিংস সেভ করুন'}
          </button>
        </div>
      </form>
    </div>
  );
}
