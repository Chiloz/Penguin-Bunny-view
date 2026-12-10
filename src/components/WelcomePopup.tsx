import React, { useEffect, useMemo } from 'react';
import { Play, X } from 'lucide-react';
import { UserProfile } from '../types';
import { getWelcomeGreeting } from '../utils/greetingEngine';

interface WelcomePopupProps {
  currentUser: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onExploreCatalog?: () => void;
}

/**
 * Welcome card shown once per sign-in. One greeting, one action. Bottom sheet on phones,
 * centred card on larger screens. Escape, the X, or tapping outside all dismiss it.
 */
export const WelcomePopup: React.FC<WelcomePopupProps> = ({ currentUser, isOpen, onClose, onExploreCatalog }) => {
  const greeting = useMemo(() => getWelcomeGreeting(currentUser.name), [currentUser.name, isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const letsWatch = () => {
    onClose();
    onExploreCatalog?.();
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="pv-welcome-title">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-fade-in cursor-default" />

      <div className="relative w-full sm:max-w-[420px] overflow-hidden rounded-t-[24px] sm:rounded-[24px] bg-surface-1 border border-line shadow-[0_40px_100px_-20px_rgba(0,0,0,0.9)] max-sm:animate-sheet-up sm:animate-scale-up">
        {/* Phone grab handle */}
        <div className="sm:hidden absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-white/20 z-10" />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-[18px] h-[18px]" />
        </button>

        {/* Marquee: mascot under a soft spotlight */}
        <div className="relative h-[168px] flex items-end justify-center overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(70%_90%_at_50%_100%,var(--color-accent-soft),transparent_70%)]" />
          <div className="absolute -top-10 left-1/2 -translate-x-1/2 w-[340px] h-[240px] opacity-60 bg-[conic-gradient(from_180deg_at_50%_0%,transparent_155deg,rgba(170,210,255,0.12)_175deg,rgba(190,220,255,0.18)_180deg,rgba(170,210,255,0.12)_185deg,transparent_205deg)] blur-md" />
          <img
            src="/brand/logo-mark.webp"
            alt=""
            draggable={false}
            width={512}
            height={486}
            className="relative w-[150px] h-auto -mb-1 animate-[pv-float_3.2s_ease-in-out_infinite] drop-shadow-[0_16px_24px_rgba(0,0,0,0.55)]"
          />
          <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-surface-1 to-transparent" />
        </div>

        <div className="px-6 sm:px-8 pt-3 pb-[max(env(safe-area-inset-bottom),24px)] sm:pb-8 text-center">
          <p className="eyebrow animate-fade-up" style={{ animationDelay: '60ms' }}>{greeting.dateBadge}</p>
          <h2 id="pv-welcome-title" className="mt-2 font-display text-[26px] sm:text-[28px] font-extrabold tracking-tight leading-[1.1] text-white text-balance animate-fade-up" style={{ animationDelay: '120ms' }}>
            {greeting.headline}
          </h2>
          <p className="mt-2.5 text-[15px] text-slate-300 leading-relaxed text-balance animate-fade-up" style={{ animationDelay: '180ms' }}>
            {capitalise(greeting.questionPrompt)}
          </p>

          <button type="button" onClick={letsWatch} className="btn btn-primary btn-lg w-full mt-7 animate-fade-up" style={{ animationDelay: '240ms' }}>
            <Play className="w-5 h-5 fill-current" />
            Let’s watch
          </button>
        </div>
      </div>

      <style>{`@keyframes pv-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}`}</style>
    </div>
  );
};

function capitalise(s: string): string {
  const t = (s || '').trim().replace(/^["“]|["”]$/g, '');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}
