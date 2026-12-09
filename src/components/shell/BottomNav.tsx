import React from 'react';
import { Home, ListVideo, Search, User, Users } from 'lucide-react';
import { AppTab } from './TopNav';

interface BottomNavProps {
  tab: AppTab;
  onTab: (t: AppTab) => void;
  invites: number;
}

const ITEMS: Array<{ id: AppTab; label: string; Icon: React.FC<any>; match: AppTab[] }> = [
  { id: 'home', label: 'Home', Icon: Home, match: ['home', 'movie', 'series', 'anime'] },
  { id: 'search', label: 'Search', Icon: Search, match: ['search'] },
  { id: 'together', label: 'Together', Icon: Users, match: ['together'] },
  { id: 'mylist', label: 'My List', Icon: ListVideo, match: ['mylist'] },
  { id: 'profile', label: 'Profile', Icon: User, match: ['profile'] },
];

/** Phone tab bar, in the thumb zone. Hidden from md up (desktop uses the top nav). */
export const BottomNav: React.FC<BottomNavProps> = ({ tab, onTab, invites }) => (
  <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 glass-bar border-t border-white/[0.06] pb-[env(safe-area-inset-bottom)]" aria-label="Main" data-no-ptr>
    <div className="grid grid-cols-5 h-[60px]">
      {ITEMS.map(({ id, label, Icon, match }) => {
        const active = match.includes(tab);
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              if (active && id === 'home' && tab !== 'home') onTab('home');
              else if (active) window.scrollTo({ top: 0, behavior: 'smooth' });
              else { onTab(id); window.scrollTo({ top: 0 }); }
            }}
            aria-current={active ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 transition-colors active:scale-95 ${active ? 'text-white' : 'text-white/50'}`}
          >
            <span className="relative">
              <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.3 : 1.8} />
              {id === 'together' && invites > 0 && (
                <span className="absolute -top-1 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-accent text-[9.5px] font-bold text-white flex items-center justify-center ring-2 ring-ink">{invites > 9 ? '9+' : invites}</span>
              )}
            </span>
            <span className="text-[10.5px] font-medium tracking-tight">{label}</span>
          </button>
        );
      })}
    </div>
  </nav>
);
