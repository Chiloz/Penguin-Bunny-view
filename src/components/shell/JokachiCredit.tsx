import React from 'react';

export const JOKACHI_URL = 'https://josaphatchilokoto.space';

interface JokachiCreditProps {
  /** 'line' = slim footer line, 'card' = profile/about card. */
  variant?: 'line' | 'card';
  className?: string;
}

/** Builder credit: the JKC monogram + JOKACHI, linking to josaphatchilokoto.space. */
export const JokachiCredit: React.FC<JokachiCreditProps> = ({ variant = 'line', className = '' }) => {
  if (variant === 'card') {
    return (
      <a
        href={JOKACHI_URL}
        target="_blank"
        rel="noopener"
        className={`group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-line bg-surface-1 p-4 sm:p-5 transition-colors hover:border-white/15 hover:bg-surface-2 ${className}`}
        aria-label="Designed and built by JOKACHI. Visit josaphatchilokoto.space"
      >
        <span aria-hidden className="pointer-events-none absolute -left-10 top-1/2 -translate-y-1/2 h-32 w-32 rounded-full bg-[radial-gradient(closest-side,rgba(59,130,246,0.28),transparent)] transition-opacity group-hover:opacity-100 opacity-70" />
        <img
          src="/brand/jkc-mark-240.webp"
          alt=""
          width={96}
          height={65}
          draggable={false}
          className="relative w-[72px] sm:w-[84px] h-auto shrink-0 transition-transform duration-500 group-hover:scale-105"
        />
        <span className="relative min-w-0 flex-1">
          <span className="eyebrow block">Designed &amp; built by</span>
          <span className="mt-1 block font-display text-xl font-bold tracking-[0.22em] text-white">JOKACHI</span>
          <span className="mt-0.5 block text-[11px] uppercase tracking-[0.18em] text-muted">Building a greater tomorrow</span>
        </span>
        <span className="relative hidden sm:flex items-center gap-1 text-xs font-semibold text-accent opacity-80 group-hover:opacity-100 transition-opacity">
          josaphatchilokoto.space
          <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M7 13 13 7M8 7h5v5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </a>
    );
  }

  return (
    <a
      href={JOKACHI_URL}
      target="_blank"
      rel="noopener"
      className={`group inline-flex items-center gap-2 text-xs text-faint hover:text-white transition-colors ${className}`}
      aria-label="Crafted by JOKACHI. Visit josaphatchilokoto.space"
    >
      <span>Crafted by</span>
      <img src="/brand/jkc-mark-96.webp" alt="" width={34} height={23} draggable={false} className="w-[30px] h-auto opacity-90 group-hover:opacity-100 transition-opacity" />
      <span className="font-display font-bold tracking-[0.2em] text-slate-300 group-hover:text-white transition-colors">JOKACHI</span>
    </a>
  );
};

/** Slim site footer used under the browse pages, My List, Together and Profile. */
export const AppFooter: React.FC = () => (
  <footer className="mt-16 border-t border-white/[0.05] px-4 sm:px-8 lg:px-12 py-8">
    <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
      <p className="text-xs text-faint">© {new Date().getFullYear()} Penguin View</p>
      <JokachiCredit />
    </div>
  </footer>
);
