# Pocket Plot

> Make a clever little garden in about 90 seconds.

A daily garden-packing puzzle built for Reddit (Devvit Web interactive post). Everyone gets the same six plant
pieces and the same 6×6 plot each UTC day. Rotate, flip and place pieces; score points for coverage, sun, water and
companion planting; submit; your best server-validated result counts once toward a shared community park.

## Rules
- **Base:** 10 points per planted cell. **Full kit:** +20 if all six plants are placed.
- **Sun:** +3 per plant cell orthogonally next to a sun tile.
- **Water:** +3 per plant cell orthogonally next to a water tile.
- **Companions:** +8 per shared edge between the day's two companion plants.
- Sun and water tiles can't be planted on. Untimed; no speed bonus.

## Run the local preview (no Reddit login)
```bash
cd /workspace/pocket-plot
npm install
npm run dev        # http://localhost:5173
```
The preview runs the *same* server code (`src/server/core.ts`) in the browser over an in-memory store
(`MemoryStore`), with a mock player id kept in localStorage and a few seeded sample gardeners so the leaderboard isn't
empty. Use ‹ › to browse sample days. Your in-progress layout is saved per day in localStorage.

## Tests and builds
```bash
npm test               # vitest: scoring, placement validation, kit solvability, seed stability, best-score idempotency, rate limit, atomicity
npm run build          # typecheck + preview build -> dist/preview
npm run build:devvit   # Devvit client (dist/client, talks to /api/*) + CommonJS server bundle (dist/server/index.js)
```

## Devvit (later)
`devvit.json` follows the current Devvit Web config (post entrypoint `dist/client/index.html`, server
`dist/server/index.js`, Redis permission). The server (`src/server/index.ts`) uses `@devvit/web/server`
(`createServer`, `getServerPort`, `context`, `redis`, `reddit`) with Express.
```bash
npx devvit login           # interactive browser login, required once
npm run playtest           # build + devvit playtest (set dev.subreddit in devvit.json or DEVVIT_SUBREDDIT)
npm run upload             # build + devvit upload
```
**Starting a day's game:** moderators get a subreddit menu item **“Create today's Pocket Plot”**
(`devvit.json` → `menu`, handled at `/internal/menu/create-daily-post` in `src/server/app.ts`). It calls
`reddit.submitCustomPost` once per UTC day (title “Pocket Plot · YYYY-MM-DD — make a clever little garden in 90
seconds”), stores the post under `pp:{d}:post`, and on repeat clicks just opens the existing post. Nothing is posted
automatically and no comments are made.

**App icon:** `assets/icon.png` (original 1024×1024 PNG, ~78 KB), wired via `marketingAssets.icon`.

Not done yet: review against https://developers.reddit.com/docs/devvit_rules before publishing.

## Server and fairness
- Daily kit = deterministic function of UTC date + `RULES_VERSION` (`src/shared/daily.ts`); 30 kits
  (`src/shared/kits.ts`; 7 hand-authored, 23 generated then verified; any 30 consecutive days never repeat), each proven fully solvable by a test.
- Submissions send only placements. The server replays them, rejecting unknown/duplicate pieces, out-of-bounds,
  overlaps and feature tiles, then computes the score itself. Client-sent scores or usernames are ignored.
- Player identity comes from Devvit `context.userId` (mock id in preview). Only today's date is accepted on Devvit.
- Per player per day: 25 attempts max; a per-player lock serialises submits; only a better score replaces the stored
  best. Community total grows by the *delta* of `min(best, 100)`, so each player contributes at most 100 once.

## Data stored (Redis keys, per UTC date `d`)
| Key | Value |
|---|---|
| `pp:{d}:meta` | seed, rules version, cutoff |
| `pp:{d}:best:{userId}` / `layout:{userId}` / `name:{userId}` | best score, its placements, display name |
| `pp:{d}:attempts:{userId}` | submit count (rate limit) |
| `pp:{d}:lock:{userId}` | short-lived (5 s) submit lock |
| `pp:{d}:leaderboard` | sorted set userId → best score |
| `pp:{d}:community:total` / `contributors` | park progress |
| `pp:{d}:post` (+ short `:lock`) | the day's created post id/url, so the menu doesn't double-post |

## Layout
`src/shared` game logic & API types · `src/server` core logic, store interface, Devvit entry · `src/client` React UI
and mock API · `tests` vitest suites.

Sharing is spoiler-free: the player previews the text and must confirm. In the preview it copies to the clipboard;
nothing is ever auto-posted.
