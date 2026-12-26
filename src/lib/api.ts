import { auth } from './firebase';
import type { SiteSettings, VideoItem } from '../types';

export interface UploadResult {
  url: string;
  storagePath: string;
  size: number;
  filename: string;
}

export interface UploadController {
  promise: Promise<UploadResult>;
  cancel: () => void;
}

async function getAuthHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('অ্যাডমিন অ্যাকাউন্টে লগইন করা নেই');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    ...extra,
  };
}

export function uploadMediaFile(
  file: Blob,
  folder: 'images' | 'videos',
  filename: string,
  onProgress?: (pct: number, loaded: number, total: number) => void
): UploadController {
  const xhr = new XMLHttpRequest();

  const promise = new Promise<UploadResult>((resolve, reject) => {
    const start = async () => {
      try {
        const headers = await getAuthHeaders({
          'Content-Type': file.type || (folder === 'videos' ? 'video/mp4' : 'image/jpeg'),
        });
        const query = `folder=${encodeURIComponent(folder)}&name=${encodeURIComponent(filename)}`;
        xhr.open('POST', `/api/upload?${query}`);
        Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));

        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && onProgress) {
            onProgress(Math.round((ev.loaded / ev.total) * 100), ev.loaded, ev.total);
          }
        };

        xhr.onload = () => {
          try {
            const data = JSON.parse(xhr.responseText || '{}') as Partial<UploadResult> & {
              error?: string;
            };
            if (xhr.status >= 200 && xhr.status < 300 && data.url) {
              resolve({
                url: data.url,
                storagePath: data.storagePath || data.url,
                size: data.size || 0,
                filename: data.filename || filename,
              });
            } else {
              reject(new Error(data.error || `আপলোড ব্যর্থ (${xhr.status})`));
            }
          } catch {
            reject(new Error(`আপলোড ব্যর্থ (${xhr.status})`));
          }
        };

        xhr.onerror = () => reject(new Error('সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে'));
        xhr.onabort = () => reject(new Error('ABORTED'));
        xhr.send(file);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('আপলোড শুরু করা যায়নি'));
      }
    };
    void start();
  });

  return {
    promise,
    cancel: () => xhr.abort(),
  };
}

export async function apiGetSettings(): Promise<SiteSettings> {
  const res = await fetch('/api/settings');
  if (!res.ok) throw new Error('সেটিংস লোড ব্যর্থ');
  return (await res.json()) as SiteSettings;
}

export async function apiSaveSettings(patch: SiteSettings): Promise<SiteSettings> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers,
    body: JSON.stringify(patch),
  });
  const data = (await res.json().catch(() => ({}))) as SiteSettings & { error?: string };
  if (!res.ok) throw new Error(data.error || 'সেটিংস সেভ ব্যর্থ');
  return data;
}

export async function apiGetPublicVideos(): Promise<VideoItem[]> {
  const res = await fetch('/api/videos');
  if (!res.ok) throw new Error('ভিডিও লোড ব্যর্থ');
  return (await res.json()) as VideoItem[];
}

export async function apiGetPublicVideo(id: string): Promise<VideoItem | null> {
  const res = await fetch(`/api/videos/${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('ভিডিও লোড ব্যর্থ');
  return (await res.json()) as VideoItem;
}

export async function apiGetVideoSource(
  id: string
): Promise<{ url: string; downloadUrl: string; allowDownload?: boolean }> {
  const user = auth.currentUser;
  const headers: Record<string, string> = {};
  if (user) {
    headers.Authorization = `Bearer ${await user.getIdToken()}`;
  }
  const res = await fetch(`/api/videos/${encodeURIComponent(id)}/source`, { headers });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'সোর্স লিংক পাওয়া যায়নি');
  }
  return (await res.json()) as { url: string; downloadUrl: string; allowDownload?: boolean };
}

export async function apiRecordView(id: string): Promise<void> {
  await fetch(`/api/videos/${encodeURIComponent(id)}/view`, { method: 'POST' }).catch(() => {});
}

export async function apiGetAdminVideos(): Promise<VideoItem[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/videos', { headers });
  const data = (await res.json().catch(() => ([]))) as VideoItem[] & { error?: string };
  if (!res.ok) throw new Error(data.error || 'ভিডিও লোড ব্যর্থ');
  return data;
}

export async function apiSaveVideo(video: Record<string, unknown> & { id: string }): Promise<VideoItem> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(`/api/admin/videos/${encodeURIComponent(video.id)}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(video),
  });
  const data = (await res.json().catch(() => ({}))) as VideoItem & { error?: string };
  if (!res.ok) throw new Error(data.error || 'ভিডিও সেভ ব্যর্থ');
  return data;
}

export async function apiPatchVideo(
  id: string,
  patch: { hidden?: boolean; allowDownload?: boolean }
): Promise<VideoItem> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(`/api/admin/videos/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(patch),
  });
  const data = (await res.json().catch(() => ({}))) as VideoItem & { error?: string };
  if (!res.ok) throw new Error(data.error || 'আপডেট ব্যর্থ');
  return data;
}

export async function apiDeleteVideo(id: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/admin/videos/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'মুছতে ব্যর্থ');
  }
}
