import React, { useCallback, useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { MediaEpisode, MediaItem, UserProfile } from '../types';
import { MediaCatalog } from './MediaCatalog';
import { MiniChatDrawer } from './MiniChatDrawer';
import { InstallAppModal } from './InstallAppModal';
import { TopNav, AppTab } from './shell/TopNav';
import { BottomNav } from './shell/BottomNav';
import { applyAccent } from './shell/accent';
import { ProfileScreen } from './screens/ProfileScreen';
import { TogetherScreen } from './screens/TogetherScreen';
import { MyListScreen } from './screens/MyListScreen';
import { sendPushNotification } from '../utils/notifications';
import { AppFooter } from './shell/JokachiCredit';

interface DashboardProps {
  currentUser: UserProfile;
  onLogout: () => void;
  onStartRoom: (movieTitle: string, streamUrl?: string, mediaItem?: MediaItem, episode?: MediaEpisode, seasonNumber?: number, startAt?: number) => void;
  onJoinRoom: (roomId: string) => void;
  onOpenWelcome?: () => void;
}

const TAB_KEY = 'pv_last_tab';
const VALID_TABS: AppTab[] = ['home', 'movie', 'series', 'anime', 'search', 'together', 'mylist', 'profile'];

export const Dashboard: React.FC<DashboardProps> = ({ currentUser, onLogout, onStartRoom, onJoinRoom, onOpenWelcome }) => {
  // Remember the tab across the trip into the player and back.
  const [tab, setTabState] = useState<AppTab>(() => {
    // Home-screen shortcuts open /?tab=together or /?tab=mylist
    const fromUrl = new URLSearchParams(window.location.search).get('tab') as AppTab | null;
    if (fromUrl && VALID_TABS.includes(fromUrl)) return fromUrl;
    const saved = sessionStorage.getItem(TAB_KEY) as AppTab | null;
    return saved && VALID_TABS.includes(saved) ? saved : 'home';
  });
  const setTab = useCallback((t: AppTab) => {
    setTabState(t);
    sessionStorage.setItem(TAB_KEY, t);
  }, []);

  const [searchQuery, setSearchQuery] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [chatFriend, setChatFriend] = useState<string | null>(null);
  const [installOpen, setInstallOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [invites, setInvites] = useState(0);
  const [friendsProfiles, setFriendsProfiles] = useState<UserProfile[]>([]);
  const isGuest = currentUser.uid.startsWith('demo-');

  useEffect(() => { applyAccent(currentUser.themeColor); }, [currentUser.themeColor]);

  // Friends (Firestore "in" queries take at most 30 ids; the old code crashed past that)
  const friendKey = (currentUser.friends || []).join(',');
  useEffect(() => {
    const ids = (currentUser.friends || []).slice(0, 30);
    if (!ids.length || isGuest) { setFriendsProfiles([]); return; }
    return onSnapshot(
      query(collection(db, 'users'), where('uid', 'in', ids)),
      (snap) => setFriendsProfiles(snap.docs.map((d) => d.data() as UserProfile).sort((a, b) => a.name.localeCompare(b.name))),
      (err) => console.warn('Friends listener error:', err?.code || err)
    );
  }, [friendKey, isGuest]); // eslint-disable-line react-hooks/exhaustive-deps

  // Unread messages (+ push notification for new ones after the first snapshot)
  useEffect(() => {
    if (isGuest) return;
    let first = true;
    return onSnapshot(
      query(collection(db, 'direct_messages'), where('recipientId', '==', currentUser.uid), where('isRead', '==', false)),
      (snap) => {
        setUnread(snap.size);
        if (!first) {
          snap.docChanges().forEach((c) => {
            if (c.type !== 'added') return;
            const d = c.doc.data();
            sendPushNotification(d.senderName || 'New message', {
              body: d.isInvite ? `Invited you to watch ${d.roomVideoName || 'a movie'}` : d.text || 'Sent you a message',
              tag: `msg-${c.doc.id}`,
            });
          });
        }
        first = false;
      },
      (err) => console.warn('Unread listener error:', err?.code || err)
    );
  }, [currentUser.uid, isGuest]);

  // Pending watch invites (badge on the Together tab)
  useEffect(() => {
    if (isGuest) return;
    return onSnapshot(
      query(collection(db, 'invites'), where('recipientId', '==', currentUser.uid), where('status', '==', 'pending')),
      (snap) => setInvites(snap.size),
      () => {}
    );
  }, [currentUser.uid, isGuest]);

  const openChat = useCallback((friendUid?: string) => {
    setChatFriend(friendUid || null);
    setChatOpen(true);
  }, []);

  const handleSearch = useCallback((q: string) => {
    setSearchQuery(q);
    if (q && !['home', 'movie', 'series', 'anime', 'search'].includes(tab)) setTab('home');
  }, [tab, setTab]);

  const isBrowse = tab === 'home' || tab === 'movie' || tab === 'series' || tab === 'anime' || tab === 'search';

  return (
    <div className="min-h-[100dvh] pb-[calc(env(safe-area-inset-bottom)+76px)] md:pb-12">
      <TopNav
        tab={tab}
        onTab={setTab}
        user={currentUser}
        unread={unread}
        searchQuery={searchQuery}
        onSearch={handleSearch}
        onOpenChat={() => openChat()}
        onOpenInstall={() => setInstallOpen(true)}
        onOpenWelcome={onOpenWelcome}
        onLogout={onLogout}
      />

      <main>
        {isBrowse && (
          <MediaCatalog
            currentUser={currentUser}
            view={tab as any}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onStartRoom={onStartRoom}
          />
        )}
        {tab === 'together' && (
          <TogetherScreen currentUser={currentUser} friendsProfiles={friendsProfiles} onStartRoom={onStartRoom} onJoinRoom={onJoinRoom} onOpenChat={openChat} />
        )}
        {tab === 'mylist' && <MyListScreen currentUser={currentUser} friendsProfiles={friendsProfiles} onStartRoom={onStartRoom} />}
        {tab === 'profile' && (
          <ProfileScreen
            currentUser={currentUser}
            friendsProfiles={friendsProfiles}
            onOpenChat={openChat}
            onOpenInstall={() => setInstallOpen(true)}
            onOpenWelcome={onOpenWelcome}
            onLogout={onLogout}
          />
        )}
      </main>

      <AppFooter />

      <BottomNav tab={tab} onTab={(t) => { if (t !== 'search') setSearchQuery(''); setTab(t); }} invites={invites} />

      <MiniChatDrawer
        currentUser={currentUser}
        friendsProfiles={friendsProfiles}
        onStartRoom={onStartRoom as any}
        onJoinRoom={onJoinRoom}
        isOpen={chatOpen}
        onClose={() => setChatOpen(false)}
        initialSelectedFriendId={chatFriend}
      />

      <InstallAppModal isOpen={installOpen} onClose={() => setInstallOpen(false)} />
    </div>
  );
};
