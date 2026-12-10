import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addDoc, collection, limit, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { ArrowDown, SendHorizontal, Smile } from 'lucide-react';
import { db } from '../../firebase';
import { UserProfile } from '../../types';
import { Avatar } from '../shell/Avatar';
import { REACTION_EMOJIS } from './PlayerControls';

export interface RoomChatMessage {
  id: string;
  text: string;
  senderId: string;
  senderName: string;
  senderPic?: string;
  timestamp: any;
  pending?: boolean;
}

interface RoomChatProps {
  roomId: string;
  currentUser: UserProfile;
  hostId?: string;
  onReact: (text: string) => void;
  /** Called for messages from other people that arrive live (used for the fullscreen toast). */
  onIncoming?: (m: RoomChatMessage) => void;
}

const MAX_LEN = 500;
const QUICK = ['😂', '🔥', '😮', '😭', '❤️', '👀'];

const toMs = (t: any): number => {
  if (!t) return Date.now();
  if (typeof t.toMillis === 'function') return t.toMillis();
  if (typeof t.seconds === 'number') return t.seconds * 1000;
  return Date.now();
};

const timeLabel = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * Live room chat (laptop sidebar, and the panel under the video on phones). Messages live in rooms/{roomId}/messages (last 150 shown).
 * Typing never touches playback: the keyboard shortcuts in the player ignore inputs.
 */
export const RoomChat: React.FC<RoomChatProps> = ({ roomId, currentUser, hostId, onReact, onIncoming }) => {
  const [messages, setMessages] = useState<RoomChatMessage[]>([]);
  const [pending, setPending] = useState<RoomChatMessage[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [atBottom, setAtBottom] = useState(true);
  const [unseen, setUnseen] = useState(0);
  const [showEmoji, setShowEmoji] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const firstLoad = useRef(true);
  const onIncomingRef = useRef(onIncoming);
  onIncomingRef.current = onIncoming;
  const atBottomRef = useRef(true);
  atBottomRef.current = atBottom;

  useEffect(() => {
    firstLoad.current = true;
    const q = query(collection(db, `rooms/${roomId}/messages`), orderBy('timestamp', 'desc'), limit(150));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })).reverse() as RoomChatMessage[];
        if (!firstLoad.current) {
          snap.docChanges().forEach((c) => {
            if (c.type !== 'added') return;
            const m = { id: c.doc.id, ...(c.doc.data() as any) } as RoomChatMessage;
            if (m.senderId === currentUser.uid) return;
            onIncomingRef.current?.(m);
            if (!atBottomRef.current) setUnseen((n) => n + 1);
          });
        }
        firstLoad.current = false;
        setMessages(list);
        setPending((p) => p.filter((pm) => !list.some((m) => m.senderId === pm.senderId && m.text === pm.text && toMs(m.timestamp) >= toMs(pm.timestamp) - 60000)));
      },
      (err) => {
        console.warn('Room chat listener error:', err?.code || err);
        setError(err?.code === 'permission-denied' ? 'Chat needs the latest Firestore rules deployed.' : 'Chat is offline. Reconnecting…');
      }
    );
  }, [roomId, currentUser.uid]);

  const all = [...messages, ...pending];

  // Stick to the bottom when new messages arrive (unless the person scrolled up to read)
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && atBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [all.length]);

  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    setAtBottom(bottom);
    if (bottom) setUnseen(0);
  };

  const jumpDown = () => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    setUnseen(0);
  };

  const send = async (raw?: string) => {
    const body = (raw ?? text).trim().slice(0, MAX_LEN);
    if (!body) return;
    if (raw === undefined) setText('');
    setError('');
    const local: RoomChatMessage = {
      id: `local-${Date.now()}`,
      text: body,
      senderId: currentUser.uid,
      senderName: currentUser.name,
      senderPic: currentUser.profilePic,
      timestamp: { toMillis: () => Date.now() },
      pending: true,
    };
    setPending((p) => [...p, local]);
    setAtBottom(true);
    try {
      await addDoc(collection(db, `rooms/${roomId}/messages`), {
        text: body,
        roomId,
        senderId: currentUser.uid,
        senderName: currentUser.name.slice(0, 100),
        senderPic: (currentUser.profilePic || '').startsWith('data:') ? '' : (currentUser.profilePic || '').slice(0, 8),
        timestamp: serverTimestamp(),
      });
    } catch (e: any) {
      setPending((p) => p.filter((m) => m.id !== local.id));
      if (raw === undefined) setText(body);
      setError(e?.code === 'permission-denied' ? "Message wasn't sent: the chat rules aren't deployed yet." : "Message wasn't sent. Check your connection.");
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    e.stopPropagation(); // never let typing reach the player's keyboard shortcuts
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  // Group consecutive messages from the same person within 3 minutes
  const rows = all.map((m, i) => {
    const prev = all[i - 1];
    const grouped = !!prev && prev.senderId === m.senderId && toMs(m.timestamp) - toMs(prev.timestamp) < 180000;
    return { m, grouped };
  });

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="relative flex-1 min-h-0">
        <div ref={listRef} onScroll={onScroll} className="absolute inset-0 overflow-y-auto overscroll-contain px-3 py-3">
          {all.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <span className="w-11 h-11 rounded-2xl bg-white/[0.05] flex items-center justify-center text-xl">💬</span>
              <p className="text-sm font-semibold text-white mt-3">Say something</p>
              <p className="text-xs text-faint mt-1 leading-relaxed">Messages here are only seen by people in this room.</p>
            </div>
          ) : (
            <ul className="space-y-0.5">
              {rows.map(({ m, grouped }) => {
                const mine = m.senderId === currentUser.uid;
                return (
                  <li key={m.id} className={`flex gap-2.5 ${grouped ? '' : 'pt-2.5'} ${m.pending ? 'opacity-60' : ''}`}>
                    <div className="w-8 shrink-0">
                      {!grouped && <Avatar user={{ name: m.senderName, profilePic: mine ? currentUser.profilePic : m.senderPic }} size={30} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      {!grouped && (
                        <p className="text-[12px] leading-none mb-1 flex items-baseline gap-1.5">
                          <span className={`font-semibold ${mine ? 'text-accent' : 'text-white'}`}>{mine ? 'You' : m.senderName}</span>
                          {hostId === m.senderId && <span className="text-[9.5px] font-semibold uppercase tracking-wider text-amber-300">Host</span>}
                          <span className="text-faint text-[10.5px] tabular">{timeLabel(toMs(m.timestamp))}</span>
                        </p>
                      )}
                      <p className="text-[13.5px] text-slate-200 leading-snug break-words whitespace-pre-wrap">{m.text}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {!atBottom && (
          <button type="button" onClick={jumpDown} className="absolute bottom-3 left-1/2 -translate-x-1/2 h-8 px-3 rounded-full bg-surface-3 border border-line text-xs font-semibold text-white flex items-center gap-1.5 shadow-lg animate-fade-up">
            <ArrowDown className="w-3.5 h-3.5" /> {unseen ? `${unseen} new` : 'Latest'}
          </button>
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-white/[0.06] p-3 space-y-2">
        {error && <p className="text-[11.5px] text-rose-300 px-1">{error}</p>}

        {showEmoji && (
          <div className="grid grid-cols-6 gap-1.5 animate-fade-up">
            {REACTION_EMOJIS.map((e) => (
              <button key={e} type="button" onClick={() => { onReact(e); setShowEmoji(false); }} className="h-10 rounded-xl text-xl bg-white/[0.05] hover:bg-white/10 active:scale-110 transition-all" aria-label={`Float ${e} over the video`}>
                {e}
              </button>
            ))}
            <p className="col-span-6 text-[10.5px] text-faint text-center">Floats over the video for everyone</p>
          </div>
        )}

        <div className="flex gap-1 overflow-x-auto no-scrollbar">
          {QUICK.map((q) => (
            <button key={q} type="button" onClick={() => void send(q)} className="shrink-0 h-8 w-9 rounded-lg text-base hover:bg-white/[0.07] active:scale-110 transition-all" aria-label={`Send ${q}`}>
              {q}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); void send(); }}
          className="flex items-end gap-1.5 rounded-xl bg-surface-2 border border-line focus-within:border-accent/50 focus-within:ring-[3px] focus-within:ring-accent-soft transition-all pl-1.5 pr-1.5 py-1.5"
        >
          <button type="button" onClick={() => setShowEmoji((v) => !v)} aria-label="Reactions" aria-pressed={showEmoji} className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center transition-colors ${showEmoji ? 'text-accent bg-accent-soft' : 'text-muted hover:text-white'}`}>
            <Smile className="w-[18px] h-[18px]" />
          </button>
          <textarea
            ref={inputRef}
            rows={1}
            value={text}
            maxLength={MAX_LEN}
            onChange={(e) => {
              setText(e.target.value);
              const el = e.target;
              el.style.height = 'auto';
              el.style.height = `${Math.min(el.scrollHeight, 110)}px`;
            }}
            onKeyDown={onKeyDown}
            placeholder="Message the room"
            enterKeyHint="send"
            autoComplete="off"
            // 16px on phones: iOS zooms the whole page into any input with smaller text.
            className="flex-1 min-w-0 resize-none bg-transparent py-2 text-[16px] sm:text-[14px] text-white placeholder:text-faint focus:outline-none max-h-[110px] leading-snug"
          />
          <button type="submit" disabled={!text.trim()} aria-label="Send" className="w-9 h-9 shrink-0 rounded-lg bg-accent-strong text-white flex items-center justify-center disabled:opacity-30 disabled:bg-transparent disabled:text-muted transition-all active:scale-90">
            <SendHorizontal className="w-[17px] h-[17px]" />
          </button>
        </form>
      </div>
    </div>
  );
};
