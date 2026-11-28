# SproutGrid

A daily garden-packing puzzle for Reddit. Everyone gets the same six plants and the same 6×6 plot each UTC day. You have about a minute and a half to make a clever little garden, submit it, and add your best official score to a shared community park.

It is meant for anyone who likes a short daily puzzle. You do not need an account to look, but you must be signed in to Reddit to submit a garden.

## How a day works

1. A new plot opens at midnight UTC. The day's name, sun and water tiles, and companion plants are the same for everyone.
2. Pick a plant, then tap a square on the plot. That square is the shape's anchor (its first, top-left-most cell). Rotate or flip before you place. Tap a planted piece to lift it.
3. Score comes from planted cells, plants sitting next to sun or water, companion plants sharing an edge, and a small bonus if you place the whole kit. There is no timer and no speed bonus. The "about 90 seconds" line is how long a thoughtful round usually takes, not a limit.
4. You have 25 tries per day. Only your best official, server-checked score counts. Each person can add at most 100 points to that day's community park.
5. After you submit, you see one result card: your official score, daily streak, whether it is a new best, how much you added to the park, tries left, and a countdown to the next UTC day. From there you can try again (if you have tries left), copy a spoiler-free share line, optionally comment your score as yourself ("Comment score"), or subscribe to the community. None of those sharing steps are required to play.

The feed shows a short splash card for the day (name, date, today's plot, park progress, and a recap of yesterday when one exists). Tap **Play today's garden** to open the full puzzle. The feed card itself does not scroll.

## How to play (short rules)

- Base: 10 points per planted cell. Full kit: +20 if all six plants are placed.
- Sun: +3 per plant cell next to a sun tile (orthogonally). Water: +3 per plant cell next to a water tile.
- Companions: +8 per shared edge between the day's two companion plants.
- You cannot plant on sun or water tiles.
- Every day has one perfect score (worked out ahead of time by an exact solver and checked by tests). The game shows your score out of it and a rating: Seedling, Budding garden, Green thumb, Master gardener, or Perfect garden.
- Controls: tap a plant, then tap a square (a dashed preview shows where it lands). On a phone you can also drag on the plot and lift where it fits. Rotate or flip works on a planted piece too, if it still fits. Keyboard: arrows, Enter, R rotate, F flip, U undo, 1-6 pick a plant, Esc closes windows.

## Local preview (no Reddit login)

```bash
npm install
npm run dev        # opens the splash at http://localhost:5173/splash.html
```

In the preview you can browse sample days with ‹ ›, and **Play today's garden** opens the puzzle in the same browser tab. Your in-progress layout and park progress are kept in this browser.

```bash
npm test               # scoring, placement, kits, routes, splash/post styles, deletions, TTLs
npm run typecheck
npm run build          # preview build → dist/preview
npm run build:devvit   # Reddit client + server bundle
```

## On Reddit (playtest only, do not publish)

This app is built for a private upload and a playtest in a small public test subreddit. Do **not** submit it for publishing until you are asked to.

- App listing (private upload): https://developers.reddit.com/apps/sproutgrid
- Test subreddit: https://www.reddit.com/r/sproutgrid_dev

A new daily post is created once per UTC day, automatically at midnight UTC, when the app is first installed, or from the moderator menu item **Create today's SproutGrid**. The title names the game, the UTC date, and invites you to make a clever little garden in 90 seconds. If today's post already exists, a second click just opens it. When a post is created, the app also pins a comment where people can share their spoiler-free scores.

After `devvit login`:

```bash
npm run playtest           # build + playtest in your test subreddit
npm run upload             # private upload only
```

## If something goes wrong

Use **Report a problem** in the splash, the play screen, or the result card. You can send a short note (optional, never required to play) or message the community's moderators on Reddit.

## Data we store, and how long

Per UTC day we store the day's kit seed, each player's best score and layout, display name, try count, the leaderboard, park totals, and the day's post and pinned-comment ids. We also store a per-player daily streak, a subscribed flag, and the last garden flair we awarded. Problem reports include the short note and the player id so we can look into a bug.

Daily, report, and streak keys expire within 30 days. Devvit Web 0.15.2 has no account-deletion trigger, so personal keys are also collected under a per-user index and can be removed by our cleanup helper if that hook arrives later. If a daily post is deleted on Reddit, we delete the stored records for that post and day. If a comment we recorded is deleted, we delete that stored comment. We do not post scores or comments as you unless you confirm a separate "Comment score" action. Garden flair is never applied to moderators of the community, so a MOD flair is left alone.

## For reviewers

- The game runs as a Devvit Web interactive post. The feed entry is a tall splash (`splash.html`); play happens in expanded mode (`index.html`).
- Scoring is computed on the server from placements only. Client-sent scores and names are ignored.
- There are 60 unique daily kits; any 60 consecutive UTC days never repeat a kit, and each kit is solvable.
