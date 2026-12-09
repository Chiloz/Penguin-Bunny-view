# Penguin View

Movies, series and anime you watch together, in perfect sync. React 19 + Vite + Tailwind v4 on Firebase (Auth, Firestore, Storage), installable as a PWA.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000 (Express server + Vite)
npm run build      # production build into dist/
```

## Deploy

```bash
firebase deploy --only hosting            # the web app
firebase deploy --only firestore:rules    # REQUIRED after pulling ui-overhaul-v2 (security fixes)
```

The project uses the personal Firebase account (`josaphatkychiloz@gmail.com`), project `penguin-view-sync`.

## Structure

| Path | What lives there |
| --- | --- |
| `src/components/shell/` | Top nav, phone bottom nav, avatar, brand mark, accent colours |
| `src/components/media/` | Hero, shelves, poster cards, artwork fallbacks, title detail sheet |
| `src/components/screens/` | Watch together, My List, Profile |
| `src/components/MediaCatalog.tsx` | Browse, category pages, search, admin actions |
| `src/player/` | Playback engine (source fallback chain, Archive.org resolver), room sync |
| `src/components/VideoPlayer.tsx` | Player screen, controls, episodes, invites |
| `src/utils/watchHistory.ts` | Continue watching (stored per device) |
| `firestore.rules` | Security rules |
