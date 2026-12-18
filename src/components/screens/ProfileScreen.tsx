import React, { useEffect, useState } from 'react';
import { collection, doc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import { Bell, Check, ChevronRight, Copy, Download, LogOut, MessageCircle, PartyPopper, Upload, UserPlus, Volume2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { UserProfile } from '../../types';
import { Avatar } from '../shell/Avatar';
import { requestNotificationPermission, sendPushNotification } from '../../utils/notifications';
import { currentNotificationPermission } from '../../native/bridge';
import { ACCENTS } from '../shell/accent';
import { JokachiCredit } from '../shell/JokachiCredit';

interface ProfileScreenProps {
  currentUser: UserProfile;
  friendsProfiles: UserProfile[];
  onOpenChat: (friendUid: string) => void;
  onOpenInstall: () => void;
  onOpenWelcome?: () => void;
  onLogout: () => void;
}

const EMOJI_PRESETS = ['🐧', '🐰', '🦊', '🐼', '🐨', '🦁', '🐯', '🐸', '🐙', '🦄', '🍿', '🎬'];

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ currentUser, friendsProfiles, onOpenChat, onOpenInstall, onOpenWelcome, onLogout }) => {
  const isGuest = currentUser.uid.startsWith('demo-');

  // Profile form ---------------------------------------------------------------
  const [name, setName] = useState(currentUser.name);
  const [profilePic, setProfilePic] = useState(currentUser.profilePic || '🐧');
  const [themeColor, setThemeColor] = useState(currentUser.themeColor || 'sky');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [picError, setPicError] = useState('');

  useEffect(() => {
    setName(currentUser.name);
    setProfilePic(currentUser.profilePic || '🐧');
    setThemeColor(currentUser.themeColor || 'sky');
  }, [currentUser.name, currentUser.profilePic, currentUser.themeColor]);

  const dirty = name.trim() !== currentUser.name || profilePic !== (currentUser.profilePic || '🐧') || themeColor !== (currentUser.themeColor || 'sky');

  const onPickPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPicError('');
    if (!file.type.startsWith('image/')) { setPicError('Choose an image file.'); return; }
    if (file.size > 8 * 1024 * 1024) { setPicError('That image is over 8 MB. Pick a smaller one.'); return; }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        // Square-crop and shrink to 256px so the Firestore doc stays small (no 1 MB limit drama).
        const SIZE = 256;
        const canvas = document.createElement('canvas');
        canvas.width = SIZE; canvas.height = SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const m = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, SIZE, SIZE);
        setProfilePic(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => setPicError("Couldn't read that image.");
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name.trim() || isGuest) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), { name: name.trim().slice(0, 100), profilePic, themeColor });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.uid}`);
    } finally {
      setSaving(false);
    }
  };

  // Notifications ----------------------------------------------------------------
  const [notif, setNotif] = useState<string>(() => currentNotificationPermission());
  const enableNotifs = async () => {
    const result = await requestNotificationPermission();
    setNotif(currentNotificationPermission());
    if (result === 'granted') sendPushNotification('Notifications are on', { body: "You'll hear about messages and watch invites from friends." });
  };

  // Friends ----------------------------------------------------------------------
  const [code, setCode] = useState('');
  const [friendMsg, setFriendMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyCode = async () => {
    try { await navigator.clipboard.writeText(currentUser.friendCode); } catch { /* clipboard blocked */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const addFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!c) return;
    if (c === currentUser.friendCode) { setFriendMsg({ ok: false, text: "That's your own code." }); return; }
    setAdding(true);
    setFriendMsg(null);
    try {
      const snap = await getDocs(query(collection(db, 'users'), where('friendCode', '==', c)));
      if (snap.empty) { setFriendMsg({ ok: false, text: 'No one has that code. Check the spelling.' }); return; }
      const friend = snap.docs[0].data() as UserProfile;
      if ((currentUser.friends || []).includes(friend.uid)) { setFriendMsg({ ok: false, text: `You and ${friend.name} are already friends.` }); return; }
      await updateDoc(doc(db, 'users', currentUser.uid), { friends: [...(currentUser.friends || []), friend.uid] });
      // Write ourselves into their list too (Firestore rules allow exactly this one change).
      if (!(friend.friends || []).includes(currentUser.uid)) {
        try {
          await updateDoc(doc(db, 'users', friend.uid), { friends: [...(friend.friends || []), currentUser.uid] });
        } catch {
          setFriendMsg({ ok: true, text: `Added ${friend.name}. They'll see you once they add your code too.` });
          setCode('');
          return;
        }
      }
      setFriendMsg({ ok: true, text: `You and ${friend.name} are now friends.` });
      setCode('');
    } catch (err) {
      console.error(err);
      setFriendMsg({ ok: false, text: 'Something went wrong. Try again.' });
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 pt-[calc(env(safe-area-inset-top)+76px)] md:pt-28 pb-8 space-y-8 animate-fade-in">
      {/* Identity */}
      <section className="flex items-center gap-4 sm:gap-5">
        <Avatar user={{ name, profilePic }} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white truncate">{currentUser.name}</h1>
          <p className="text-sm text-muted truncate">{currentUser.email || 'Guest session (nothing is saved)'}</p>
          <button type="button" onClick={copyCode} className="mt-2 inline-flex items-center gap-2 h-8 px-3 rounded-full bg-white/[0.06] hover:bg-white/10 text-xs text-slate-200 transition-colors">
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-muted" />}
            Friend code <span className="font-code text-white tracking-wider">{currentUser.friendCode}</span>
          </button>
        </div>
      </section>

      {/* Edit profile */}
      <Section title="Profile">
        <form onSubmit={save} className="p-4 sm:p-5 space-y-5">
          <div>
            <label htmlFor="pv-name" className="block text-sm font-medium text-slate-200 mb-1.5">Display name</label>
            <input id="pv-name" className="field" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} disabled={isGuest} />
          </div>

          <div>
            <p className="text-sm font-medium text-slate-200 mb-2">Avatar</p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="btn btn-secondary btn-sm cursor-pointer">
                <Upload className="w-4 h-4" /> Upload photo
                <input type="file" accept="image/*" className="hidden" onChange={onPickPhoto} disabled={isGuest} />
              </label>
              <div className="flex flex-wrap gap-1.5">
                {EMOJI_PRESETS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => setProfilePic(e)}
                    aria-pressed={profilePic === e}
                    className={`w-10 h-10 rounded-full text-xl flex items-center justify-center transition-all ${profilePic === e ? 'bg-white/15 ring-2 ring-accent' : 'bg-white/[0.04] hover:bg-white/10'}`}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>
            {picError && <p className="text-xs text-rose-300 mt-2">{picError}</p>}
          </div>

          <div>
            <p className="text-sm font-medium text-slate-200 mb-2">Accent colour</p>
            <div className="flex flex-wrap gap-2.5">
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  title={a.label}
                  aria-label={a.label}
                  aria-pressed={themeColor === a.id}
                  onClick={() => setThemeColor(a.id)}
                  className={`w-9 h-9 rounded-full transition-all ${themeColor === a.id ? 'ring-2 ring-offset-2 ring-offset-surface-1 ring-white scale-105' : 'hover:scale-105'}`}
                  style={{ background: a.color }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button type="submit" disabled={!dirty || saving || isGuest || !name.trim()} className="btn btn-primary">
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            {saved && <span className="text-sm text-emerald-300 flex items-center gap-1.5 animate-fade-in"><Check className="w-4 h-4" /> Saved</span>}
          </div>
        </form>
      </Section>

      {/* Friends */}
      <Section title={`Friends${friendsProfiles.length ? ` · ${friendsProfiles.length}` : ''}`}>
        <form onSubmit={addFriend} className="p-4 sm:p-5 flex gap-2">
          <input
            className="field font-code uppercase tracking-[0.2em] text-center"
            placeholder="FRIEND CODE"
            maxLength={6}
            value={code}
            onChange={(e) => { setCode(e.target.value.toUpperCase()); setFriendMsg(null); }}
            disabled={isGuest}
            autoCapitalize="characters"
            autoComplete="off"
          />
          <button type="submit" disabled={adding || !code.trim() || isGuest} className="btn btn-accent shrink-0">
            <UserPlus className="w-4 h-4" /> {adding ? 'Adding…' : 'Add'}
          </button>
        </form>
        {friendMsg && <p className={`px-5 -mt-2 pb-4 text-sm ${friendMsg.ok ? 'text-emerald-300' : 'text-rose-300'}`}>{friendMsg.text}</p>}
        {friendsProfiles.length > 0 ? (
          <ul className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
            {friendsProfiles.map((f) => (
              <li key={f.uid} className="flex items-center gap-3 px-4 sm:px-5 py-3">
                <Avatar user={f} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">{f.name}</p>
                  <p className="text-xs text-faint font-code">{f.friendCode}</p>
                </div>
                <button type="button" onClick={() => onOpenChat(f.uid)} className="btn btn-secondary btn-sm">
                  <MessageCircle className="w-4 h-4" /> Message
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 pb-5 text-sm text-muted">Share your friend code so people can add you, then message them and send watch invites.</p>
        )}
      </Section>

      {/* App */}
      <Section title="App">
        <Row icon={<Bell className="w-[18px] h-[18px]" />} label="Notifications" detail={notif === 'granted' ? 'On' : notif === 'denied' ? 'Blocked in browser settings' : notif === 'unsupported' ? 'Not supported here' : 'Off'}>
          {notif === 'default' && <button type="button" onClick={enableNotifs} className="btn btn-secondary btn-sm">Turn on</button>}
          {notif === 'granted' && (
            <button type="button" onClick={() => sendPushNotification('Penguin View', { body: 'Test notification: everything works.' })} className="btn btn-ghost btn-sm">
              <Volume2 className="w-4 h-4" /> Test
            </button>
          )}
        </Row>
        <Row icon={<Download className="w-[18px] h-[18px]" />} label="Install Penguin View" detail="Full-screen app on your phone or computer" onClick={onOpenInstall} chevron />
        {onOpenWelcome && <Row icon={<PartyPopper className="w-[18px] h-[18px]" />} label="Today's greeting" onClick={onOpenWelcome} chevron />}
        <Row icon={<LogOut className="w-[18px] h-[18px]" />} label={isGuest ? 'Leave guest session' : 'Sign out'} onClick={onLogout} danger />
      </Section>

      <section>
        <h2 className="eyebrow mb-2.5 px-1">About</h2>
        <JokachiCredit variant="card" />
        <p className="text-center text-xs text-faint mt-4">Penguin View · v2.1</p>
      </section>
    </div>
  );
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section>
    <h2 className="eyebrow mb-2.5 px-1">{title}</h2>
    <div className="card overflow-hidden">{children}</div>
  </section>
);

const Row: React.FC<{ icon: React.ReactNode; label: string; detail?: string; onClick?: () => void; chevron?: boolean; danger?: boolean; children?: React.ReactNode }> = ({ icon, label, detail, onClick, chevron, danger, children }) => {
  const inner = (
    <>
      <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${danger ? 'bg-rose-500/10 text-rose-300' : 'bg-white/[0.06] text-slate-300'}`}>{icon}</span>
      <span className="min-w-0 flex-1 text-left">
        <span className={`block text-sm font-medium ${danger ? 'text-rose-300' : 'text-white'}`}>{label}</span>
        {detail && <span className="block text-xs text-faint mt-0.5 truncate">{detail}</span>}
      </span>
      {children}
      {chevron && <ChevronRight className="w-4 h-4 text-faint" />}
    </>
  );
  const cls = 'w-full flex items-center gap-3 px-4 sm:px-5 py-3 border-b border-white/[0.06] last:border-b-0';
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} hover:bg-white/[0.03] transition-colors`}>{inner}</button>
  ) : (
    <div className={cls}>{inner}</div>
  );
};
