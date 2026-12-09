/** Accent colours a person can pick. Stored in the existing `themeColor` profile field. */
export const ACCENTS = [
  { id: 'sky', label: 'Glacier', color: '#5aa9ff', strong: '#3b8ef5' },
  { id: 'teal', label: 'Lagoon', color: '#2dd4bf', strong: '#14b8a6' },
  { id: 'emerald', label: 'Mint', color: '#34d399', strong: '#10b981' },
  { id: 'amber', label: 'Marquee', color: '#fbbf24', strong: '#f59e0b' },
  { id: 'autumn', label: 'Ember', color: '#fb923c', strong: '#f97316' },
  { id: 'rose', label: 'Coral', color: '#fb7185', strong: '#f43f5e' },
  { id: 'purple', label: 'Orchid', color: '#a78bfa', strong: '#8b5cf6' },
] as const;

/** Apply the person's accent to the whole app via CSS variables. */
export function applyAccent(themeColor?: string): void {
  const a = ACCENTS.find((x) => x.id === themeColor) || ACCENTS[0];
  const root = document.documentElement.style;
  root.setProperty('--color-accent', a.color);
  root.setProperty('--color-accent-strong', a.strong);
  const hex = a.color.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  root.setProperty('--color-accent-soft', `rgb(${r} ${g} ${b} / 0.14)`);
}
