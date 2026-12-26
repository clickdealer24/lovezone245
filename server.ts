import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.VITE_FIREBASE_PROJECT_ID ||
  'viral-bangladeshi-video';

const PRIMARY_ADMIN_UID =
  process.env.PRIMARY_ADMIN_UID || '9UESmoniD1SmpkIQwRVEzFhChs63';

const EXTRA_ADMIN_UIDS = new Set(
  String(process.env.ADMIN_UIDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);
EXTRA_ADMIN_UIDS.add(PRIMARY_ADMIN_UID);

const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const IMAGES_DIR = path.resolve(UPLOADS_DIR, 'images');
const VIDEOS_DIR = path.resolve(UPLOADS_DIR, 'videos');

for (const dir of [DATA_DIR, UPLOADS_DIR, IMAGES_DIR, VIDEOS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

interface StoredVideo {
  id: string;
  title: string;
  url?: string;
  downloadUrl?: string;
  storagePath?: string;
  platform: string;
  thumb?: string;
  thumbAuto?: string;
  ratio: '16/9' | '9/16';
  paid: boolean;
  price: number;
  desc?: string;
  hidden?: boolean;
  allowDownload?: boolean;
  views?: number;
  createdAt?: number;
}

interface LocalStore {
  settings: Record<string, unknown>;
  videos: StoredVideo[];
}

function readStore(): LocalStore {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return { settings: {}, videos: [] };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalStore>;
    return {
      settings:
        parsed.settings && typeof parsed.settings === 'object' && !Array.isArray(parsed.settings)
          ? parsed.settings
          : {},
      videos: Array.isArray(parsed.videos) ? parsed.videos : [],
    };
  } catch {
    return { settings: {}, videos: [] };
  }
}

function writeStore(store: LocalStore): void {
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function deepMerge(
  target: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...target };
  for (const [k, v] of Object.entries(patch)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (
      v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      out[k] &&
      typeof out[k] === 'object' &&
      !Array.isArray(out[k])
    ) {
      out[k] = deepMerge(
        out[k] as Record<string, unknown>,
        v as Record<string, unknown>
      );
    } else {
      out[k] = v;
    }
  }
  return out;
}

// ---------- Firebase ID Token Verification (using Google's public x509 certs) ----------
let certCache: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function getGoogleCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certCache.expiresAt && Object.keys(certCache.certs).length > 0) {
    return certCache.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Could not fetch Google signing certificates');
  }
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/);
  const maxAgeMs = (maxAgeMatch ? Number(maxAgeMatch[1]) : 3600) * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  certCache = { certs, expiresAt: now + maxAgeMs };
  return certs;
}

function base64UrlDecode(segment: string): Buffer {
  const pad = segment.length % 4 === 0 ? '' : '='.repeat(4 - (segment.length % 4));
  return Buffer.from(segment.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

interface VerifiedToken {
  uid: string;
  email?: string;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedToken | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getGoogleCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const valid = verifier.verify(cert, base64UrlDecode(sigB64));
    if (!valid) return null;

    const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
      iss?: string;
      aud?: string;
      exp?: number;
      iat?: number;
      sub?: string;
      user_id?: string;
      email?: string;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

    const uid = payload.user_id || payload.sub || '';
    if (!uid) return null;
    return { uid, email: payload.email };
  } catch {
    return null;
  }
}

async function isAdminToken(verified: VerifiedToken, rawToken: string): Promise<boolean> {
  if (EXTRA_ADMIN_UIDS.has(verified.uid)) return true;
  // Also allow any UID present in Firestore admins/{uid}
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/(default)/documents/admins/${encodeURIComponent(verified.uid)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    return resp.ok;
  } catch {
    return false;
  }
}

async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: 'অ্যাডমিন লগইন প্রয়োজন' });
    return;
  }
  const rawToken = match[1].trim();
  const verified = await verifyFirebaseIdToken(rawToken);
  if (!verified) {
    res.status(401).json({ error: 'সেশন মেয়াদোত্তীর্ণ হয়েছে, আবার লগইন করুন' });
    return;
  }
  const allowed = await isAdminToken(verified, rawToken);
  if (!allowed) {
    res.status(403).json({ error: 'এই কাজের জন্য অ্যাডমিন অনুমতি নেই' });
    return;
  }
  next();
}

// ---------- Media helpers ----------
const SAFE_FILENAME_RE = /^[A-Za-z0-9._-]+$/;

const IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/tiff': 'tiff',
};

const ALLOWED_IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff'];

const VIDEO_MIME_TO_EXT: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-m4v': 'm4v',
  'video/x-matroska': 'mkv',
  'video/x-msvideo': 'avi',
};

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  avif: 'image/avif',
  heic: 'image/heic',
  heif: 'image/heif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
};

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 500 * 1024 * 1024;

function resolveMediaPath(folder: string, filename: string): { baseDir: string; fullPath: string } | null {
  if (folder !== 'images' && folder !== 'videos') return null;
  if (!SAFE_FILENAME_RE.test(filename) || filename.includes('..')) return null;
  const baseDir = folder === 'images' ? IMAGES_DIR : VIDEOS_DIR;
  const fullPath = path.resolve(baseDir, path.basename(filename));
  if (!fullPath.startsWith(baseDir + path.sep)) return null;
  return { baseDir, fullPath };
}

function parseMediaUrl(mediaUrl?: string): { folder: string; filename: string } | null {
  if (!mediaUrl) return null;
  const m = String(mediaUrl).match(/^\/api\/media\/(images|videos)\/([A-Za-z0-9._-]+)$/);
  if (!m) return null;
  return { folder: m[1], filename: m[2] };
}

function deleteLocalMediaIfOwned(mediaUrl?: string): void {
  const parsed = parseMediaUrl(mediaUrl);
  if (!parsed) return;
  const resolved = resolveMediaPath(parsed.folder, parsed.filename);
  if (!resolved) return;
  try {
    if (fs.existsSync(resolved.fullPath)) {
      fs.unlinkSync(resolved.fullPath);
    }
  } catch {
    // ignore cleanup error
  }
}

function stripPaidFields(v: StoredVideo): StoredVideo {
  const allowDl = v.allowDownload !== false;
  if (v.paid) {
    const { url: _u, downloadUrl: _d, storagePath: _s, ...pub } = v;
    return { ...pub, allowDownload: allowDl };
  }
  if (!allowDl) {
    const { downloadUrl: _d, ...pub } = v;
    return { ...pub, allowDownload: false };
  }
  return { ...v, allowDownload: true };
}

function sanitizeDownloadName(name: string, ext: string): string {
  const base = String(name || 'media')
    .replace(/[^A-Za-z0-9._ -]+/g, ' ')
    .replace(/\s+/g, '_')
    .trim()
    .slice(0, 64);
  return `${base || 'media'}.${ext}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers compatible with iframe embedding
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Upload raw binary stream (images or videos) — Admin only
  app.post('/api/upload', requireAdmin, (req, res) => {
    const folder = String(req.query.folder || '');
    if (folder !== 'images' && folder !== 'videos') {
      res.status(400).json({ error: 'ভুল ফোল্ডার' });
      return;
    }

    const contentType = String(req.headers['content-type'] || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const rawName = String(req.query.name || 'file');
    const origExtMatch = rawName.match(/\.([A-Za-z0-9]+)$/);
    const origExt = origExtMatch ? origExtMatch[1].toLowerCase() : '';

    let ext = '';
    if (folder === 'images') {
      ext =
        IMAGE_MIME_TO_EXT[contentType] ||
        (ALLOWED_IMAGE_EXTS.includes(origExt) ? origExt : '');
      if (!ext) {
        res.status(400).json({ error: 'অনুগ্রহ করে একটি সঠিক ছবি (PNG, JPG, WEBP, GIF, AVIF, BMP, HEIC) আপলোড করুন' });
        return;
      }
    } else {
      ext =
        VIDEO_MIME_TO_EXT[contentType] ||
        (['mp4', 'webm', 'mov', 'm4v', 'mkv', 'avi'].includes(origExt) ? origExt : 'mp4');
      if (!['mp4', 'webm', 'mov', 'm4v', 'mkv', 'avi'].includes(ext)) {
        res.status(400).json({ error: 'শুধু MP4, WEBM, MOV, MKV বা AVI ভিডিও আপলোড করুন' });
        return;
      }
    }

    const maxBytes = folder === 'images' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
    const contentLength = Number(req.headers['content-length'] || 0);
    if (contentLength > maxBytes) {
      res.status(413).json({
        error: folder === 'images' ? 'ছবি ১৫ MB-এর কম হতে হবে' : 'ভিডিও ৫০০ MB-এর কম হতে হবে',
      });
      return;
    }

    const filename = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const resolved = resolveMediaPath(folder, filename);
    if (!resolved) {
      res.status(400).json({ error: 'অবৈধ ফাইলের নাম' });
      return;
    }

    const out = fs.createWriteStream(resolved.fullPath);
    let received = 0;
    let aborted = false;

    const cleanup = () => {
      if (aborted) return;
      aborted = true;
      out.destroy();
      try {
        if (fs.existsSync(resolved.fullPath)) fs.unlinkSync(resolved.fullPath);
      } catch {
        // ignore
      }
    };

    req.on('data', (chunk: Buffer) => {
      received += chunk.length;
      if (received > maxBytes) {
        cleanup();
        if (!res.headersSent) {
          res.status(413).json({
            error: folder === 'images' ? 'ছবি ১৫ MB-এর কম হতে হবে' : 'ভিডিও ৫০০ MB-এর কম হতে হবে',
          });
        }
        req.destroy();
      }
    });

    req.on('aborted', cleanup);
    req.on('error', () => {
      cleanup();
      if (!res.headersSent) {
        res.status(500).json({ error: 'আপলোড সম্পন্ন হয়নি' });
      }
    });

    out.on('error', () => {
      cleanup();
      if (!res.headersSent) {
        res.status(500).json({ error: 'ফাইল সংরক্ষণ ব্যর্থ হয়েছে' });
      }
    });

    out.on('finish', () => {
      if (aborted) return;
      if (received === 0) {
        cleanup();
        res.status(400).json({ error: 'খালি ফাইল আপলোড করা যাবে না' });
        return;
      }
      const publicUrl = `/api/media/${folder}/${filename}`;
      res.status(201).json({
        url: publicUrl,
        storagePath: publicUrl,
        size: received,
        filename,
      });
    });

    req.pipe(out);
  });

  // Stream media with HTTP Range support & optional direct download header
  app.get('/api/media/:folder/:filename', (req, res) => {
    const resolved = resolveMediaPath(String(req.params.folder), String(req.params.filename));
    if (!resolved || !fs.existsSync(resolved.fullPath)) {
      res.status(404).send('Not found');
      return;
    }

    const stat = fs.statSync(resolved.fullPath);
    const total = stat.size;
    const ext = path.extname(resolved.fullPath).replace('.', '').toLowerCase();
    const contentType = EXT_TO_MIME[ext] || 'application/octet-stream';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    if (req.query.download === '1') {
      res.status(403).send('Direct download is disabled');
      return;
    }

    const range = req.headers.range;
    if (range) {
      const m = range.match(/bytes=(\d*)-(\d*)/);
      if (!m) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(resolved.fullPath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(total));
    fs.createReadStream(resolved.fullPath).pipe(res);
  });

  // Delete media file — Admin only
  app.delete('/api/media/:folder/:filename', requireAdmin, (req, res) => {
    const resolved = resolveMediaPath(String(req.params.folder), String(req.params.filename));
    if (!resolved) {
      res.status(400).json({ error: 'অবৈধ ফাইল পাথ' });
      return;
    }
    if (fs.existsSync(resolved.fullPath)) {
      fs.unlinkSync(resolved.fullPath);
    }
    res.json({ ok: true });
  });

  // JSON parsing for API metadata routes
  app.use('/api', express.json({ limit: '5mb' }));

  const DEFAULT_SITE_NAME = 'Love♡Zone';

  function sanitizeBannerImage(raw: unknown): string {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^\/api\/media\/images\/[A-Za-z0-9._-]+$/.test(s)) return s;
    try {
      const u = new URL(s);
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        if (/\.svg(\?|#|$)/i.test(u.pathname)) return '';
        return u.toString();
      }
    } catch {
      // invalid URL
    }
    return '';
  }

  function sanitizeBannerLink(raw: unknown): string {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^#v=[\w-]+$/.test(s)) return s;
    try {
      const u = new URL(s);
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        return u.toString();
      }
    } catch {
      // invalid URL
    }
    return '';
  }

  function sanitizeHeroBanners(raw: unknown): Array<{ id: string; image: string; title: string; link: string }> {
    if (!Array.isArray(raw)) return [];
    const out: Array<{ id: string; image: string; title: string; link: string }> = [];
    for (const item of raw.slice(0, 6)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const obj = item as Record<string, unknown>;
      const image = sanitizeBannerImage(obj.image);
      if (!image) continue;
      const rawId = String(obj.id || '').trim().replace(/[^A-Za-z0-9_-]/g, '');
      const id = rawId || `b_${Date.now()}_${out.length}`;
      const title = String(obj.title || '').trim().slice(0, 120);
      const link = sanitizeBannerLink(obj.link);
      out.push({ id, image, title, link });
    }
    return out;
  }

  // Public site settings
  app.get('/api/settings', (_req, res) => {
    const store = readStore();
    const currentName = String(store.settings.siteName || '').trim();
    res.json({
      ...store.settings,
      siteName: currentName || DEFAULT_SITE_NAME,
    });
  });

  // Admin save settings
  app.put('/api/settings', requireAdmin, (req, res) => {
    const patch = req.body;
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      res.status(400).json({ error: 'অবৈধ সেটিংস ডেটা' });
      return;
    }
    const cleanPatch = { ...(patch as Record<string, unknown>) };
    if ('heroBanners' in cleanPatch) {
      cleanPatch.heroBanners = sanitizeHeroBanners(cleanPatch.heroBanners);
    }
    const store = readStore();
    store.settings = deepMerge(store.settings, cleanPatch);
    writeStore(store);
    const currentName = String(store.settings.siteName || '').trim();
    res.json({
      ...store.settings,
      siteName: currentName || DEFAULT_SITE_NAME,
    });
  });

  // Public videos list (paid source URLs stripped)
  app.get('/api/videos', (_req, res) => {
    const store = readStore();
    const list = store.videos
      .filter((v) => !v.hidden && v.platform !== 'youtube')
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .map(stripPaidFields);
    res.json(list);
  });

  // Public single video
  app.get('/api/videos/:id', (req, res) => {
    const store = readStore();
    const found = store.videos.find((v) => v.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'ভিডিও পাওয়া যায়নি' });
      return;
    }
    res.json(stripPaidFields(found));
  });

  // Protected source URL for paid videos (admin OR verified buyer in Firestore)
  app.get('/api/videos/:id/source', async (req, res) => {
    const store = readStore();
    const found = store.videos.find((v) => v.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'ভিডিও পাওয়া যায়নি' });
      return;
    }
    if (!found.paid) {
      res.json({
        url: found.url || '',
        downloadUrl: found.allowDownload === false ? '' : found.downloadUrl || '',
        allowDownload: found.allowDownload !== false,
      });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      res.status(401).json({ error: 'লগইন প্রয়োজন' });
      return;
    }
    const rawToken = match[1].trim();
    const verified = await verifyFirebaseIdToken(rawToken);
    if (!verified) {
      res.status(401).json({ error: 'সেশন অবৈধ' });
      return;
    }
    if (await isAdminToken(verified, rawToken)) {
      res.json({
        url: found.url || '',
        downloadUrl: found.allowDownload === false ? '' : found.downloadUrl || '',
        allowDownload: found.allowDownload !== false,
      });
      return;
    }

    // Check Firestore purchase record using caller's own token
    try {
      const purchaseId = `${verified.uid}_${found.id}`;
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        FIREBASE_PROJECT_ID
      )}/databases/(default)/documents/purchases/${encodeURIComponent(purchaseId)}`;
      const resp = await fetch(url, {
        headers: { Authorization: `Bearer ${rawToken}` },
      });
      if (resp.ok) {
        res.json({
          url: found.url || '',
          downloadUrl: found.allowDownload === false ? '' : found.downloadUrl || '',
          allowDownload: found.allowDownload !== false,
        });
        return;
      }
    } catch {
      // fall through
    }
    res.status(403).json({ error: 'ভিডিওটি আনলক করা হয়নি' });
  });

  // Increment view counter
  app.post('/api/videos/:id/view', (req, res) => {
    const store = readStore();
    const found = store.videos.find((v) => v.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    found.views = (Number(found.views) || 0) + 1;
    writeStore(store);
    res.json({ views: found.views });
  });

  // Admin videos list (includes hidden and paid source URLs)
  app.get('/api/admin/videos', requireAdmin, (_req, res) => {
    const store = readStore();
    const list = [...store.videos].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    res.json(list);
  });

  // Admin create/update video
  app.put('/api/admin/videos/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^[A-Za-z0-9_-]{3,80}$/.test(id)) {
      res.status(400).json({ error: 'অবৈধ ভিডিও আইডি' });
      return;
    }
    const body = req.body as Partial<StoredVideo>;
    if (!body || typeof body.title !== 'string' || !body.title.trim()) {
      res.status(400).json({ error: 'ভিডিওর টাইটেল দিন' });
      return;
    }
    if (!body.url || typeof body.url !== 'string' || !body.url.trim()) {
      res.status(400).json({ error: 'ভিডিও আপলোড করুন অথবা লিংক দিন' });
      return;
    }

    const store = readStore();
    const idx = store.videos.findIndex((v) => v.id === id);
    const existing = idx >= 0 ? store.videos[idx] : null;

    // Clean up replaced local media files
    if (existing) {
      if (existing.url && existing.url !== body.url) {
        deleteLocalMediaIfOwned(existing.url);
      }
      if (existing.thumb && existing.thumb !== body.thumb) {
        deleteLocalMediaIfOwned(existing.thumb);
      }
    }

    const item: StoredVideo = {
      id,
      title: body.title.trim(),
      url: body.url.trim(),
      downloadUrl: typeof body.downloadUrl === 'string' ? body.downloadUrl.trim() : '',
      storagePath: typeof body.storagePath === 'string' ? body.storagePath.trim() : '',
      platform: typeof body.platform === 'string' ? body.platform : 'direct',
      thumb: typeof body.thumb === 'string' ? body.thumb.trim() : '',
      thumbAuto: typeof body.thumbAuto === 'string' ? body.thumbAuto.trim() : '',
      ratio: body.ratio === '9/16' ? '9/16' : '16/9',
      paid: Boolean(body.paid),
      price: body.paid ? Math.max(0, Number(body.price) || 0) : 0,
      desc: typeof body.desc === 'string' ? body.desc.trim() : '',
      hidden: Boolean(body.hidden),
      allowDownload: body.allowDownload !== false,
      views: existing ? Number(existing.views) || 0 : 0,
      createdAt: existing?.createdAt || Date.now(),
    };

    if (idx >= 0) {
      store.videos[idx] = item;
    } else {
      store.videos.unshift(item);
    }
    writeStore(store);
    res.json(item);
  });

  // Admin patch video (e.g. toggle hidden)
  app.patch('/api/admin/videos/:id', requireAdmin, (req, res) => {
    const store = readStore();
    const found = store.videos.find((v) => v.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'ভিডিও পাওয়া যায়নি' });
      return;
    }
    if (typeof req.body?.hidden === 'boolean') {
      found.hidden = req.body.hidden;
    }
    if (typeof req.body?.allowDownload === 'boolean') {
      found.allowDownload = req.body.allowDownload;
    }
    writeStore(store);
    res.json(found);
  });

  // Admin delete video + local media files
  app.delete('/api/admin/videos/:id', requireAdmin, (req, res) => {
    const store = readStore();
    const idx = store.videos.findIndex((v) => v.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'ভিডিও পাওয়া যায়নি' });
      return;
    }
    const [removed] = store.videos.splice(idx, 1);
    writeStore(store);
    deleteLocalMediaIfOwned(removed.url);
    deleteLocalMediaIfOwned(removed.downloadUrl);
    deleteLocalMediaIfOwned(removed.thumb);
    res.json({ ok: true });
  });

  // Vite dev middleware or static dist serving
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
