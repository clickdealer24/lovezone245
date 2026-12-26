import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { apiGetPublicVideos, apiGetSettings } from './lib/api';
import { auth, db } from './lib/firebase';
import type {
  NotificationItem,
  SiteSettings,
  UserProfile,
  VideoItem,
} from './types';
import { ToastProvider } from './components/ToastProvider';
import { useGlobalAd } from './components/AdSlot';
import { AdblockOverlay } from './components/AdblockOverlay';
import { AuthModal } from './components/AuthModal';
import { NotificationsModal } from './components/NotificationsModal';
import { WalletModal } from './components/WalletModal';
import { LiveChatWidget } from './components/LiveChatWidget';
import { SiteView } from './components/SiteView';
import { VideoPlayerPage } from './components/VideoPlayerPage';
import { AdminPanel } from './components/admin/AdminPanel';

type RouteState =
  | { kind: 'home' }
  | { kind: 'admin' }
  | { kind: 'video'; videoId: string };

function parseHash(): RouteState {
  const hash = window.location.hash || '';
  if (hash === '#admin' || hash.startsWith('#admin/')) {
    return { kind: 'admin' };
  }
  const match = hash.match(/^#v=([\w-]+)/);
  if (match) {
    return { kind: 'video', videoId: match[1] };
  }
  return { kind: 'home' };
}

function VidoraApp() {
  const [route, setRoute] = useState<RouteState>(() => parseHash());

  // Auth & profile
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Settings & videos
  const [settings, setSettings] = useState<SiteSettings>({});
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [videosLoading, setVideosLoading] = useState(true);
  const [videosError, setVideosError] = useState(false);

  // Notifications
  const [notesAll, setNotesAll] = useState<NotificationItem[]>([]);
  const [notesMe, setNotesMe] = useState<NotificationItem[]>([]);
  const [notesSeenAt, setNotesSeenAt] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('vn_seen')) || 0;
    } catch {
      return 0;
    }
  });

  // Modals
  const [authMode, setAuthMode] = useState<'in' | 'up' | null>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [walletTab, setWalletTab] = useState<'dep' | 'wd' | 'his' | null>(null);

  // Listen to hash route changes
  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Inject global ad script only on the public site and for non-admin users
  useGlobalAd(route.kind === 'admin' || isAdmin ? undefined : settings.ads);

  // Load settings & videos from Express backend
  const loadSiteData = useCallback(async () => {
    setVideosLoading(true);
    setVideosError(false);
    try {
      const data = await apiGetSettings();
      setSettings(data);
      const title = data.siteName?.trim() || 'Love♡Zone';
      document.title = title;
      const ogTitle = document.querySelector('meta[property="og:title"]');
      if (ogTitle) ogTitle.setAttribute('content', title);
    } catch {
      // Keep existing state on transient error
    }

    try {
      const list = await apiGetPublicVideos();
      setVideos(list);
    } catch {
      setVideosError(true);
    } finally {
      setVideosLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSiteData();
  }, [loadSiteData]);

  // Auth listener + user profile + personal notifications
  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let unsubNotesMe: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (u) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubNotesMe) {
        unsubNotesMe();
        unsubNotesMe = null;
      }

      setUser(u);
      setAuthReady(true);
      setProfile(null);
      setNotesMe([]);
      setIsAdmin(false);

      if (u) {
        if (u.uid === '9UESmoniD1SmpkIQwRVEzFhChs63') {
          setIsAdmin(true);
        } else {
          getDoc(doc(db, 'admins', u.uid))
            .then((snap) => {
              if (snap.exists()) setIsAdmin(true);
            })
            .catch(() => {});
        }
        const userRef = doc(db, 'users', u.uid);
        getDoc(userRef)
          .then((snap) => {
            if (!snap.exists()) {
              return setDoc(userRef, {
                email: u.email || '',
                name: u.displayName || '',
                balance: 0,
                createdAt: serverTimestamp(),
              });
            }
            return undefined;
          })
          .catch(() => {})
          .finally(() => {
            unsubProfile = onSnapshot(
              userRef,
              (snap) => {
                setProfile(
                  snap.exists()
                    ? (snap.data() as UserProfile)
                    : { email: u.email || '', name: u.displayName || '', balance: 0 }
                );
              },
              () => {}
            );
          });

        unsubNotesMe = onSnapshot(
          query(collection(db, 'notifications'), where('to', '==', u.uid)),
          (snap) => {
            setNotesMe(
              snap.docs.map((d) => ({
                ...(d.data() as Omit<NotificationItem, 'id'>),
                id: d.id,
              }))
            );
          },
          () => {}
        );
      }
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
      if (unsubNotesMe) unsubNotesMe();
    };
  }, []);

  // Global notifications
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'notifications'), where('to', '==', 'all')),
      (snap) => {
        setNotesAll(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<NotificationItem, 'id'>),
            id: d.id,
          }))
        );
      },
      () => {}
    );
    return () => unsub();
  }, []);

  const mergedNotes = useMemo(() => {
    return [...notesAll, ...notesMe].sort(
      (a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0)
    );
  }, [notesAll, notesMe]);

  const unreadNotesCount = useMemo(() => {
    return mergedNotes.filter(
      (n) => n.at && n.at.seconds * 1000 > notesSeenAt
    ).length;
  }, [mergedNotes, notesSeenAt]);

  const videosById = useMemo(() => {
    const map: Record<string, VideoItem> = {};
    videos.forEach((v) => {
      map[v.id] = v;
    });
    return map;
  }, [videos]);

  const openVideo = useCallback((id: string) => {
    window.location.hash = `#v=${encodeURIComponent(id)}`;
  }, []);

  const closeVideo = useCallback(() => {
    if (window.history.length > 1 && /#v=/.test(window.location.hash)) {
      window.history.back();
      window.setTimeout(() => {
        if (/#v=/.test(window.location.hash)) {
          window.location.hash = '';
        }
      }, 150);
    } else {
      window.location.hash = '';
    }
  }, []);

  const exitAdminToSite = useCallback(() => {
    window.location.hash = '';
    loadSiteData();
  }, [loadSiteData]);

  const handleOpenNotifications = useCallback(() => {
    setShowNotes(true);
    const now = Date.now();
    setNotesSeenAt(now);
    try {
      localStorage.setItem('vn_seen', String(now));
    } catch {
      // ignore
    }
  }, []);

  const handleOpenWallet = useCallback(
    (tab: 'dep' | 'wd' | 'his' = 'dep') => {
      if (!user) {
        setAuthMode('in');
        return;
      }
      setWalletTab(tab);
    },
    [user]
  );

  const handleAuthSuccess = useCallback(async (signedUser: User) => {
    if (signedUser.uid === '9UESmoniD1SmpkIQwRVEzFhChs63') {
      setIsAdmin(true);
      window.location.hash = '#admin';
      return;
    }
    try {
      const snap = await getDoc(doc(db, 'admins', signedUser.uid));
      if (snap.exists()) {
        setIsAdmin(true);
        window.location.hash = '#admin';
      }
    } catch {
      // Non-admin stays on site
    }
  }, []);

  if (route.kind === 'admin') {
    return (
      <AdminPanel
        user={user}
        authReady={authReady}
        siteName={settings.siteName}
        logo={settings.logo}
        onExitToSite={exitAdminToSite}
        onVideosChanged={() => {
          void loadSiteData();
        }}
        onSettingsSaved={(updated) => {
          setSettings((prev) => ({ ...prev, ...updated }));
          const nextName =
            updated.siteName !== undefined
              ? updated.siteName.trim() || 'Love♡Zone'
              : settings.siteName?.trim() || 'Love♡Zone';
          document.title = nextName;
          const ogTitle = document.querySelector('meta[property="og:title"]');
          if (ogTitle) ogTitle.setAttribute('content', nextName);
        }}
      />
    );
  }

  return (
    <>
      <SiteView
        settings={settings}
        videos={videos}
        videosLoading={videosLoading}
        videosError={videosError}
        user={user}
        isAdmin={isAdmin}
        profile={profile}
        unreadNotesCount={unreadNotesCount}
        onOpenAuth={(mode = 'in') => setAuthMode(mode)}
        onOpenNotifications={handleOpenNotifications}
        onOpenWallet={handleOpenWallet}
        onOpenVideo={openVideo}
        onOpenAdmin={() => {
          window.location.hash = '#admin';
        }}
      />

      {route.kind === 'video' && (
        <VideoPlayerPage
          videoId={route.videoId}
          initialVideo={videosById[route.videoId] || null}
          settings={settings}
          user={user}
          isAdmin={isAdmin}
          profile={profile}
          onClose={closeVideo}
          onRequireAuth={() => setAuthMode('in')}
          onOpenWallet={handleOpenWallet}
        />
      )}

      <LiveChatWidget
        user={user}
        profile={profile}
        onRequireAuth={() => setAuthMode('in')}
      />

      <AdblockOverlay settings={settings} />

      {authMode && (
        <AuthModal
          initialMode={authMode}
          onClose={() => setAuthMode(null)}
          onAuthSuccess={(u) => void handleAuthSuccess(u)}
        />
      )}

      {showNotes && (
        <NotificationsModal
          notes={mergedNotes}
          onClose={() => setShowNotes(false)}
        />
      )}

      {walletTab && user && (
        <WalletModal
          user={user}
          profile={profile}
          settings={settings}
          initialTab={walletTab}
          onClose={() => setWalletTab(null)}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <VidoraApp />
    </ToastProvider>
  );
}
