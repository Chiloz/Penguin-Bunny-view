import React, { useState } from 'react';
import { ArrowRight, HardDrive, Link2, MessageCircle, Plus, Users } from 'lucide-react';
import { UserProfile } from '../../types';
import { IncomingInvitesBanner } from '../IncomingInvitesBanner';
import { Avatar } from '../shell/Avatar';

interface TogetherScreenProps {
  currentUser: UserProfile;
  friendsProfiles: UserProfile[];
  onStartRoom: (title: string, streamUrl?: string) => void;
  onJoinRoom: (roomId: string) => void;
  onOpenChat: (friendUid?: string) => void;
}

/** Accepts a bare room id or any URL with ?room=ID (also tolerates pasted text around the link). */
export function extractRoomId(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const m = text.match(/[?&]room=([A-Za-z0-9_-]{6,})/);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{6,64}$/.test(text)) return text;
  return null;
}

export const TogetherScreen: React.FC<TogetherScreenProps> = ({ currentUser, friendsProfiles, onStartRoom, onJoinRoom, onOpenChat }) => {
  const [title, setTitle] = useState('');
  const [link, setLink] = useState('');
  const [joinError, setJoinError] = useState('');
  const [starting, setStarting] = useState(false);

  const join = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractRoomId(link);
    if (!id) { setJoinError("That doesn't look like a room link or room code."); return; }
    onJoinRoom(id);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 pt-[calc(env(safe-area-inset-top)+76px)] md:pt-28 pb-8 animate-fade-in">
      <header className="max-w-2xl">
        <p className="eyebrow mb-2">Watch party</p>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">Watch together</h1>
        <p className="text-muted mt-2 leading-relaxed">
          Play, pause and seek stay in sync for everyone in the room. Pick a title from the library, or play a file each of you has on your own device.
        </p>
      </header>

      <div className="mt-6">
        <IncomingInvitesBanner currentUser={currentUser} onStartRoom={onStartRoom as any} onJoinRoom={onJoinRoom} />
      </div>

      <div className="mt-6 grid md:grid-cols-2 gap-4">
        <form
          className="card p-5 sm:p-6 flex flex-col"
          onSubmit={async (e) => {
            e.preventDefault();
            setStarting(true);
            try { await onStartRoom(title.trim() || 'Movie night'); } finally { setStarting(false); }
          }}
        >
          <span className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center"><HardDrive className="w-5 h-5" /></span>
          <h2 className="font-display text-lg font-bold text-white mt-4">Start a room with your own file</h2>
          <p className="text-sm text-muted mt-1 leading-relaxed">Everyone opens their own copy of the video. Nothing is uploaded, and it uses no data while you watch.</p>
          <label htmlFor="pv-room-title" className="sr-only">Room title</label>
          <input id="pv-room-title" className="field mt-5" placeholder="What are you watching?" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
          <button type="submit" disabled={starting} className="btn btn-primary mt-3 w-full">
            <Plus className="w-4 h-4" /> {starting ? 'Creating room…' : 'Create room'}
          </button>
        </form>

        <form className="card p-5 sm:p-6 flex flex-col" onSubmit={join}>
          <span className="w-10 h-10 rounded-xl bg-white/[0.06] text-slate-200 flex items-center justify-center"><Link2 className="w-5 h-5" /></span>
          <h2 className="font-display text-lg font-bold text-white mt-4">Join a friend’s room</h2>
          <p className="text-sm text-muted mt-1 leading-relaxed">Paste the invite link they sent you, or just the room code.</p>
          <label htmlFor="pv-room-link" className="sr-only">Room link or code</label>
          <input
            id="pv-room-link"
            className="field mt-5"
            placeholder="https://…/?room=…"
            value={link}
            onChange={(e) => { setLink(e.target.value); setJoinError(''); }}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
          {joinError && <p className="text-xs text-rose-300 mt-2">{joinError}</p>}
          <button type="submit" disabled={!link.trim()} className="btn btn-secondary mt-3 w-full">
            Join room <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>

      <section className="mt-10">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-xl font-bold text-white">Friends</h2>
          <button type="button" onClick={() => onOpenChat()} className="btn btn-ghost btn-sm"><MessageCircle className="w-4 h-4" /> Messages</button>
        </div>
        {friendsProfiles.length ? (
          <div className="flex gap-4 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-1">
            {friendsProfiles.map((f) => (
              <button key={f.uid} type="button" onClick={() => onOpenChat(f.uid)} className="group shrink-0 w-[76px] flex flex-col items-center text-center">
                <span className="rounded-full ring-2 ring-transparent group-hover:ring-accent transition-all p-0.5">
                  <Avatar user={f} size={60} />
                </span>
                <span className="mt-2 text-xs text-slate-200 font-medium line-clamp-1 w-full">{f.name.split(' ')[0]}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="card p-5 flex items-center gap-4">
            <span className="w-10 h-10 rounded-xl bg-white/[0.06] text-slate-300 flex items-center justify-center shrink-0"><Users className="w-5 h-5" /></span>
            <p className="text-sm text-muted">Add friends with their friend code in your Profile, then send them invites straight from the player.</p>
          </div>
        )}
      </section>

      <section className="mt-10 grid sm:grid-cols-3 gap-4">
        {[
          ['1', 'Pick something', 'Open any title and press Play. A private room is created for it.'],
          ['2', 'Invite', 'Tap the invite button in the player and send the link or message a friend.'],
          ['3', 'Watch in sync', 'Anyone can pause or seek. Everyone follows within a second.'],
        ].map(([n, t, d]) => (
          <div key={n} className="p-1">
            <span className="text-sm font-semibold text-accent tabular">{n}</span>
            <p className="text-white font-semibold mt-1">{t}</p>
            <p className="text-sm text-muted mt-1 leading-relaxed">{d}</p>
          </div>
        ))}
      </section>
    </div>
  );
};
