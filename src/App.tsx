import { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { MediaEpisode, MediaItem, UserProfile } from './types';
import { Auth } from './components/Auth';
import { Dashboard } from './components/Dashboard';
import { VideoPlayer } from './components/VideoPlayer';
import { FloatingNotificationBanner } from './components/FloatingNotificationBanner';
import { PullToRefresh } from './components/PullToRefresh';
import { WelcomePopup } from './components/WelcomePopup';
import { UploadProvider } from './context/UploadContext';
import { UploadQueueBar } from './components/UploadQueueBar';
import { BrandMark } from './components/shell/BrandMark';

type DemoUser = { uid: string; displayName: string; isDemo: true };

const generateFriendCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const rnd = new Uint32Array(6);
  crypto.getRandomValues(rnd);
  for (let i = 0; i < 6; i++) code += chars[rnd[i] % chars.length];
  return code;
};

export default function App() {
  const [user, setUser] = useState<User | DemoUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [isWelcomeOpen, setIsWelcomeOpen] = useState(false);
  const [updateReady, setUpdateReady] = useState<boolean>(() => !!(window as any).__PV_UPDATE_READY__);

  useEffect(() => {
    const on = () => setUpdateReady(true);
    window.addEventListener('pv-update-ready', on);
    return () => window.removeEventListener('pv-update-ready', on);
  }, []);

  // 1. Auth state
  useEffect(() => {
    return onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setLoading(false);
      } else {
        setLoading(true);
      }
    });
  }, []);

  // 2. Profile (created on the fly if the sign-up write never landed: previously that left people
  //    stuck on the sign-in screen forever with "profile doc not found").
  useEffect(() => {
    if (!user) return;

    if ((user as DemoUser).isDemo) {
      setProfile({
        uid: user.uid,
        name: (user as DemoUser).displayName || 'Guest',
        email: '',
        profilePic: '🐧',
        themeColor: 'sky',
        friendCode: 'GUEST1',
        friends: [],
      });
      setLoading(false);
      return;
    }

    const fbUser = user as User;
    const ref = doc(db, 'users', fbUser.uid);
    let creating = false;
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile({ ...data, email: data.email || fbUser.email || '', friends: data.friends || [] });
          setLoading(false);
          return;
        }
        if ((snap as any).metadata?.fromCache || creating) return; // wait for the server before deciding it's missing
        creating = true;
        setDoc(ref, {
          uid: fbUser.uid,
          name: (fbUser.displayName || fbUser.email?.split('@')[0] || 'Penguin').slice(0, 100),
          email: fbUser.email || '',
          profilePic: '🐧',
          themeColor: 'sky',
          friendCode: generateFriendCode(),
          friends: [],
        }).catch((err) => {
          handleFirestoreError(err, OperationType.CREATE, `users/${fbUser.uid}`);
          setLoading(false);
        });
      },
      (err) => {
        console.error(err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [user]);

  // 3. Invite links (?room=ID)
  useEffect(() => {
    const roomParam = new URLSearchParams(window.location.search).get('room');
    if (roomParam) {
      const clean = roomParam.trim();
      sessionStorage.setItem('pendingRoomId', clean);
      setActiveRoomId(clean);
    }
  }, []);

  useEffect(() => {
    if (profile && !activeRoomId) {
      const pending = sessionStorage.getItem('pendingRoomId');
      if (pending) {
        sessionStorage.removeItem('pendingRoomId');
        setActiveRoomId(pending);
      }
    }
  }, [profile, activeRoomId]);

  // Welcome greeting: once per sign-in, never on top of a movie.
  useEffect(() => {
    if (!profile || activeRoomId) return;
    const welcomedKey = `pv_welcomed_${profile.uid}`;
    const justLoggedIn = sessionStorage.getItem('just_logged_in') === 'true';
    if (!sessionStorage.getItem(welcomedKey) || justLoggedIn) {
      sessionStorage.setItem(welcomedKey, 'true');
      sessionStorage.removeItem('just_logged_in');
      const t = setTimeout(() => setIsWelcomeOpen(true), 700);
      return () => clearTimeout(t);
    }
  }, [profile, activeRoomId]);

  // Start a room for a title (cloud stream, or local-file room when there is no URL)
  const handleStartRoom = async (
    movieTitle: string,
    streamUrl?: string,
    mediaItem?: MediaItem | any,
    episode?: MediaEpisode | any,
    seasonNumber?: number,
    startAt?: number
  ) => {
    if (!profile) return;
    const roomId = doc(collection(db, 'rooms')).id;
    const displayName = episode?.title
      ? `${movieTitle} - S${seasonNumber || 1}E${episode.episodeNumber || 1}: ${episode.title}`
      : movieTitle;

    const payload: Record<string, any> = {
      roomId,
      hostId: profile.uid,
      hostName: profile.name,
      videoName: displayName,
      isPlaying: false,
      currentTime: Math.max(0, Math.floor(startAt || 0)),
      lastUpdatedAt: serverTimestamp(),
      senderId: profile.uid,
    };
    if (streamUrl) payload.streamUrl = streamUrl;
    if (mediaItem?.id) payload.mediaId = mediaItem.id;
    if (mediaItem?.type) payload.mediaType = mediaItem.type;
    if (seasonNumber) payload.seasonNumber = seasonNumber;
    if (episode?.title) {
      payload.currentEpisodeName = displayName;
      payload.currentEpisodeIndex = (episode.episodeNumber || 1) - 1;
      payload.episodeNumber = episode.episodeNumber || 1;
    }

    try {
      await setDoc(doc(db, 'rooms', roomId), payload);
      const url = `${window.location.origin}/?room=${roomId}`;
      window.history.pushState({ pvRoom: true, path: url }, '', url);
      setActiveRoomId(roomId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}`);
    }
  };

  const handleJoinRoom = (roomId: string) => {
    const clean = roomId?.trim();
    if (!clean) return;
    setActiveRoomId(clean);
    const url = `${window.location.origin}/?room=${clean}`;
    window.history.pushState({ pvRoom: true, path: url }, '', url);
  };

  const handleLeaveRoom = () => {
    sessionStorage.removeItem('pendingRoomId');
    if (window.history.state && window.history.state.pvRoom) {
      window.history.back(); // popstate below does the state change
    } else {
      const clean = window.location.origin + window.location.pathname;
      window.history.replaceState({ path: clean }, '', clean);
      setActiveRoomId(null);
    }
  };

  // Phone Back button / swipe-back leaves the movie, not the app.
  useEffect(() => {
    const onPop = () => {
      const room = new URLSearchParams(window.location.search).get('room');
      setActiveRoomId(room ? room.trim() : null);
      if (!room) sessionStorage.removeItem('pendingRoomId');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  if (loading) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-ink">
        <div className="animate-fade-in flex flex-col items-center">
          <BrandMark size={56} />
          <div className="mt-8 h-[3px] w-28 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full w-1/3 rounded-full bg-accent animate-[loadbar_1.1s_ease-in-out_infinite]" />
          </div>
        </div>
        <style>{`@keyframes loadbar{0%{transform:translateX(-110%)}100%{transform:translateX(330%)}}`}</style>
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <Auth
        onAuthSuccess={() => {}}
        onDemoLogin={(guestName) => {
          const demoUid = `demo-${Math.random().toString(36).slice(2, 11)}`;
          sessionStorage.setItem('just_logged_in', 'true');
          setUser({ uid: demoUid, displayName: guestName || 'Guest', isDemo: true });
        }}
      />
    );
  }

  return (
    <UploadProvider>
      <PullToRefresh disabled={!!activeRoomId}>
        <div className="min-h-[100dvh] bg-ink relative">
          <FloatingNotificationBanner />
          <UploadQueueBar />

          <WelcomePopup
            currentUser={profile}
            isOpen={isWelcomeOpen}
            onClose={() => setIsWelcomeOpen(false)}
            onExploreCatalog={() => setIsWelcomeOpen(false)}
          />

          {activeRoomId ? (
            <VideoPlayer roomId={activeRoomId} currentUser={profile} onLeave={handleLeaveRoom} />
          ) : (
            <Dashboard
              currentUser={profile}
              onLogout={() => {
                sessionStorage.removeItem(`pv_welcomed_${profile.uid}`);
                if ((user as DemoUser).isDemo) { setUser(null); setProfile(null); return; }
                auth.signOut();
              }}
              onStartRoom={handleStartRoom}
              onJoinRoom={handleJoinRoom}
              onOpenWelcome={() => setIsWelcomeOpen(true)}
            />
          )}
        </div>

        {updateReady && !activeRoomId && (
          <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+84px)] md:bottom-6 inset-x-3 z-[60] flex justify-center pointer-events-none">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="pointer-events-auto btn btn-primary shadow-2xl animate-fade-up"
            >
              A new version is ready · Update
            </button>
          </div>
        )}
      </PullToRefresh>
    </UploadProvider>
  );
}
