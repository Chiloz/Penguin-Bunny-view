import React, { useState } from 'react';
import { UserProfile } from '../../types';
import { WatchList } from '../WatchList';
import { SharedWatchLists } from '../SharedWatchLists';

interface MyListScreenProps {
  currentUser: UserProfile;
  friendsProfiles: UserProfile[];
  onStartRoom: (title: string, streamUrl?: string) => void;
}

export const MyListScreen: React.FC<MyListScreenProps> = ({ currentUser, friendsProfiles, onStartRoom }) => {
  const [tab, setTab] = useState<'mine' | 'shared'>('mine');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 pt-[calc(env(safe-area-inset-top)+76px)] md:pt-28 pb-8 animate-fade-in">
      <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">My List</h1>
      <p className="text-muted mt-2">Track what you want to watch, rate what you’ve seen, and keep shared lists with friends.</p>

      <div role="tablist" className="mt-6 inline-flex p-1 rounded-xl bg-surface-2 border border-line">
        {([
          ['mine', 'My list'],
          ['shared', 'Shared with friends'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`h-9 px-4 rounded-lg text-sm font-semibold transition-colors ${tab === id ? 'bg-white text-black' : 'text-muted hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5 card p-3 sm:p-5">
        {tab === 'mine' ? (
          <WatchList currentUser={currentUser} selectedFriend={null} onStartRoom={onStartRoom as any} />
        ) : (
          <SharedWatchLists currentUser={currentUser} friendsProfiles={friendsProfiles} onStartRoom={onStartRoom as any} />
        )}
      </div>
    </div>
  );
};
