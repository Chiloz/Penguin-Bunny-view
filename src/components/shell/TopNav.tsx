import React, { useEffect, useRef, useState } from 'react';
import { Bell, Download, LogOut, MessageCircle, PartyPopper, Search, Settings, X } from 'lucide-react';
import { UserProfile } from '../../types';
import { BrandMark } from './BrandMark';
import { Avatar } from './Avatar';

export type AppTab = 'home' | 'movie' | 'series' | 'anime' | 'search' | 'together' | 'mylist' | 'profile';

interface TopNavProps {
  tab: AppTab;
  onTab: (t: AppTab) => void;
  user: UserProfile;
  unread: number;
  searchQuery: string;
  onSearch: (q: string) => void;
  onOpenChat: () => void;
  onOpenInstall: () => void;
  onOpenWelcome?: () => void;
  onLogout: () => void;
}

const DESKTOP_LINKS: Array<[AppTab, string]> = [
  ['home', 'Home'],
  ['movie', 'Movies'],
  ['series', 'Series'],
  ['anime', 'Anime'],
  ['mylist', 'My List'],
  ['together', 'Watch together'],
];

const BROWSE_TABS: AppTab[] = ['home', 'movie', 'series', 'anime'];

export const TopNav: React.FC<TopNavProps> = ({ tab, onTab, user, unread, searchQuery, onSearch, onOpenChat, onOpenInstall, onOpenWelcome, onLogout }) => {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(!!searchQuery);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [menuOpen]);

  // "/" focuses search on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        setSearchOpen(true);
        requestAnimationFrame(() => searchRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const solid = scrolled || !BROWSE_TABS.includes(tab) || !!searchQuery;
  const showChips = BROWSE_TABS.includes(tab) && !searchQuery;

  return (
    <header className="fixed top-0 inset-x-0 z-50" data-no-ptr>
      <div className={`transition-[background-color,backdrop-filter,border-color] duration-300 border-b ${solid ? 'glass-bar border-white/[0.06]' : 'bg-transparent border-transparent'}`}>
        {!solid && <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/70 via-black/30 to-transparent h-[140%] pointer-events-none" />}

        <div className="max-w-[1600px] mx-auto h-14 md:h-[68px] px-4 sm:px-8 lg:px-12 flex items-center gap-6 pt-[env(safe-area-inset-top)] box-content">
          <button type="button" onClick={() => { onSearch(''); onTab('home'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-label="Penguin View home" className="shrink-0">
            <BrandMark size={30} withWordmark />
          </button>

          {/* Desktop links */}
          <nav className="hidden md:flex items-center gap-1 lg:gap-2 min-w-0" aria-label="Primary">
            {DESKTOP_LINKS.map(([id, label]) => {
              const active = tab === id && !searchQuery;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => { onSearch(''); onTab(id); window.scrollTo({ top: 0 }); }}
                  aria-current={active ? 'page' : undefined}
                  className={`relative px-2.5 py-2 text-[14px] font-medium whitespace-nowrap transition-colors ${active ? 'text-white' : 'text-white/65 hover:text-white'}`}
                >
                  {label}
                  <span className={`absolute left-2.5 right-2.5 -bottom-[1px] h-[2px] rounded-full bg-accent transition-opacity ${active ? 'opacity-100' : 'opacity-0'}`} />
                </button>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            {/* Desktop search */}
            <div className={`hidden md:flex items-center h-10 rounded-full transition-all duration-300 ${searchOpen ? 'w-64 lg:w-72 bg-black/50 border border-white/15 pl-3 pr-1' : 'w-10'}`}>
              <button
                type="button"
                aria-label="Search"
                onClick={() => { setSearchOpen(true); requestAnimationFrame(() => searchRef.current?.focus()); }}
                className={`shrink-0 flex items-center justify-center text-white/85 hover:text-white ${searchOpen ? 'w-5' : 'icon-btn w-10 h-10'}`}
              >
                <Search className="w-[19px] h-[19px]" />
              </button>
              {searchOpen && (
                <>
                  <input
                    ref={searchRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => onSearch(e.target.value)}
                    onBlur={() => { if (!searchQuery) setSearchOpen(false); }}
                    onKeyDown={(e) => { if (e.key === 'Escape') { onSearch(''); setSearchOpen(false); (e.target as HTMLInputElement).blur(); } }}
                    placeholder="Titles, genres, years"
                    className="flex-1 min-w-0 bg-transparent px-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none"
                  />
                  {searchQuery && (
                    <button type="button" aria-label="Clear" onMouseDown={(e) => e.preventDefault()} onClick={() => onSearch('')} className="w-8 h-8 rounded-full flex items-center justify-center text-white/60 hover:text-white">
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </>
              )}
            </div>

            <button type="button" onClick={onOpenChat} aria-label={`Messages${unread ? `, ${unread} unread` : ''}`} className="icon-btn relative text-white/85 hover:text-white">
              <MessageCircle className="w-[21px] h-[21px]" />
              {unread > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-accent text-[10px] font-bold text-white flex items-center justify-center ring-2 ring-ink tabular">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </button>

            {/* Account menu (desktop) / Profile tab (phone) */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => (window.matchMedia('(min-width: 768px)').matches ? setMenuOpen((v) => !v) : onTab('profile'))}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Account"
                className="ml-1 rounded-full ring-2 ring-transparent hover:ring-white/25 transition-all"
              >
                <Avatar user={user} size={32} />
              </button>
              {menuOpen && (
                <div role="menu" className="absolute right-0 mt-3 w-64 rounded-xl bg-surface-2 border border-line shadow-[0_24px_60px_-12px_rgba(0,0,0,0.8)] p-1.5 animate-scale-up origin-top-right">
                  <div className="px-3 py-2.5 flex items-center gap-3">
                    <Avatar user={user} size={38} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{user.name}</p>
                      <p className="text-xs text-faint truncate">{user.email || 'Guest session'}</p>
                    </div>
                  </div>
                  <div className="h-px bg-line my-1" />
                  <MenuItem icon={<Settings className="w-4 h-4" />} label="Profile & settings" onClick={() => { setMenuOpen(false); onTab('profile'); }} />
                  <MenuItem icon={<Bell className="w-4 h-4" />} label="Notifications" onClick={() => { setMenuOpen(false); onTab('profile'); }} />
                  {onOpenWelcome && <MenuItem icon={<PartyPopper className="w-4 h-4" />} label="Today's greeting" onClick={() => { setMenuOpen(false); onOpenWelcome(); }} />}
                  <MenuItem icon={<Download className="w-4 h-4" />} label="Install the app" onClick={() => { setMenuOpen(false); onOpenInstall(); }} />
                  <div className="h-px bg-line my-1" />
                  <MenuItem icon={<LogOut className="w-4 h-4" />} label="Sign out" onClick={() => { setMenuOpen(false); onLogout(); }} />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Phone category chips */}
        {showChips && (
          <div className="md:hidden flex gap-2 px-4 pb-2.5 overflow-x-auto no-scrollbar">
            {(['movie', 'series', 'anime'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tab === t}
                onClick={() => { onTab(tab === t ? 'home' : t); window.scrollTo({ top: 0 }); }}
                className={`h-8 px-3.5 rounded-full text-[13px] font-semibold border transition-colors ${
                  tab === t ? 'bg-white text-black border-white' : 'border-white/30 text-white/90 bg-black/20 backdrop-blur-sm'
                }`}
              >
                {t === 'movie' ? 'Movies' : t === 'series' ? 'Series' : 'Anime'}
              </button>
            ))}
            {tab !== 'home' && (
              <button type="button" onClick={() => onTab('home')} aria-label="Clear category" className="h-8 w-8 shrink-0 rounded-full border border-white/30 text-white/80 flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};

const MenuItem: React.FC<{ icon: React.ReactNode; label: string; onClick: () => void }> = ({ icon, label, onClick }) => (
  <button type="button" role="menuitem" onClick={onClick} className="w-full h-10 px-3 rounded-lg flex items-center gap-3 text-sm text-slate-200 hover:bg-white/[0.06] hover:text-white transition-colors">
    <span className="text-muted">{icon}</span>
    {label}
  </button>
);
