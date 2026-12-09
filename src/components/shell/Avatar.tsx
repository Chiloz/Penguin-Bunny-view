import React from 'react';

type AvatarUser = { name?: string; profilePic?: string };

const isImage = (p?: string) => !!p && (p.startsWith('data:image/') || /^https?:\/\//.test(p));

/** Photo, emoji, or initial — always a clean circle. */
export const Avatar: React.FC<{ user: AvatarUser; size?: number; className?: string }> = ({ user, size = 32, className = '' }) => {
  const pic = user.profilePic;
  const style = { width: size, height: size, fontSize: size * 0.52 };
  if (isImage(pic)) {
    return <img src={pic} alt={user.name || ''} style={style} className={`rounded-full object-cover shrink-0 bg-surface-3 ${className}`} draggable={false} />;
  }
  const glyph = pic && pic.trim() ? pic : (user.name || '?').trim().charAt(0).toUpperCase();
  return (
    <span style={style} className={`rounded-full shrink-0 inline-flex items-center justify-center bg-surface-3 ring-1 ring-white/10 text-white font-semibold leading-none select-none ${className}`}>
      {glyph}
    </span>
  );
};
