import React from 'react';

interface LiquidGlassCardProps {
  children: React.ReactNode;
  className?: string;
  intensity?: 'light' | 'dark' | 'glass';
  onClick?: () => void;
  id?: string;
}

/**
 * Legacy card wrapper used by the older screens. Kept API-compatible, but it now renders the calm
 * solid "surface" style from the design system instead of glare + blur glass.
 */
export const LiquidGlassCard: React.FC<LiquidGlassCardProps> = ({ children, className = '', onClick, id }) => (
  <div
    id={id}
    onClick={onClick}
    className={`relative rounded-[20px] bg-surface-1 border border-line ${
      onClick ? 'cursor-pointer transition-colors hover:bg-surface-2 active:scale-[0.995]' : ''
    } ${className}`}
  >
    <div className="relative p-4 sm:p-6">{children}</div>
  </div>
);
