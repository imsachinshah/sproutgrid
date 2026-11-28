# Devpost submission draft for SproutGrid

Paste these answers into the "Enter a Submission" form on [Reddit's Game of the Day Hackathon](https://redditgameofday2026.devpost.com/). Deadline: Tuesday, December 8, 2026, 6:00 PM Pacific Time, which is Wednesday, December 9, 2026, 7:30 AM IST.

This is a draft only. Do not publish the Devvit app. Do not post anything new until you choose to. SproutGrid is a new game built for this hackathon, not a port, so leave the Best Ported Daily Game option unchecked.

All text below is in English, as the rules require.

---

## Project name

SproutGrid

## Tagline

Devpost usually caps this at about 60 characters. Use this one (44 characters):

Pack today's plants. Chase a perfect garden.

Backups, if the form wants something shorter or more descriptive:

- A daily garden puzzle for everyone on Reddit (45)
- A daily 6x6 garden-packing puzzle on Reddit (43)

## Built with

Add these tags (and any close matches the form suggests):

- Devvit
- Devvit Web
- TypeScript
- Preact
- Vite
- Node.js
- Redis
- Express
- HTML
- CSS
- @devvit/analytics

## Required links

### App listing

https://developers.reddit.com/apps/sproutgrid

The app is uploaded privately as version 0.0.1. It is not published, which is what the organizers asked for.

### Test subreddit

https://www.reddit.com/r/sproutgrid_dev

Before you submit, confirm in Reddit that this community is public and has fewer than 200 members. If you prefer to keep it private, install [devvit-dev-bot](https://developers.reddit.com/apps/devvit-dev-bot) so hackathon admins can join automatically. The safest path is a public subreddit under 200 members, with the bot installed as well.

### Demo post running the game

Paste the exact URL of today's SproutGrid post in r/sproutgrid_dev here before you submit:

`TODO: paste the post URL, for example https://www.reddit.com/r/sproutgrid_dev/comments/...`

Judges score the game from this link, so use a public post that opens the live game. The feed card should be self-explanatory.

## Optional links

### Demo video

Optional, but helpful. The video must be under 1 minute, show the game actually running, and be public on YouTube, Vimeo, Facebook Video, or Youku. After you upload it, paste the public link here:

`TODO: paste the public video URL`

A shot list and voiceover are in `video-script.md`.

### Public code repository

Optional. Leave this blank unless you later publish the code yourself.

`TODO: paste a public repo URL only if you have one`

---

## Project description

Paste the sections below into the description (or the matching labeled boxes, if the form splits them). Keep the headings.

### Inspiration

I wanted a daily puzzle that feels like tending a small garden, not racing a clock. Everyone on Reddit should get the same plot and the same plants each day, so friends can compare gardens without spoiling the layout. I also wanted a shared goal, not only a leaderboard: when you submit your best garden, it helps grow a community park that the whole subreddit unlocks together.

### What it does

SproutGrid is a daily garden-packing puzzle that runs inside a Reddit post.

Each UTC day, every player gets the same 6x6 plot and the same kit of six plant-shaped pieces. The day's name, sun tiles, water tiles, and companion plants are identical for everyone. You place the pieces by tapping or dragging, and you can rotate or flip them (including after they are planted, if they still fit). You cannot plant on sun or water tiles.

Scoring is simple and visible while you play:

- 10 points per planted cell
- +3 for each plant cell sitting next to a sun tile, and +3 for each plant cell next to a water tile (orthogonally)
- +8 for each shared edge between that day's two companion plants
- +20 if you place the whole kit

There is no timer and no speed bonus. The "about 90 seconds" line is how long a thoughtful round usually takes, not a limit.

Every kit has one perfect score, worked out ahead of time. After you submit, the result card shows your official score out of that perfect score, plus a rating: Seedling, Budding garden, Green thumb, Master gardener, or Perfect garden. You get 25 tries per day. Only your best official score counts.

That score is checked on the server by replaying your placements. A score sent by the client is ignored.

The daily loop is built for Reddit:

- A tall splash card in the feed shows the game name, the date, today's plot, park progress, and (when it exists) a short recap of yesterday's top score and park total. Tap Play today's garden to open the puzzle in expanded mode.
- After you submit, one result card shows your score, streak, park contribution, tries left, and a countdown to the next UTC day. From there you can try again, copy a spoiler-free share line, comment your score as yourself (only after you confirm), or subscribe to the community so tomorrow's garden shows up in your feed.
- Today's top layouts appear with player snoovatars when Reddit provides them.
- Your best garden adds up to 100 points to that day's shared community park. As the park grows, decorations unlock: Mossy Bench, Pebble Path, Lantern Arch, Koi Fountain, and Grand Greenhouse.
- Playing can award garden flair such as Seedling Planter, 3-Day Sprout, or Sunlit Keeper. Flair is never applied to community moderators, so a MOD flair is left alone.
- A new daily post is created once per UTC day (at midnight UTC, on install, or from the moderator menu). The app pins a comment where people can share spoiler-free scores.

You can look without a Reddit account. You must be signed in to submit a garden, comment, or subscribe.

### How I built it

SproutGrid is a Devvit Web 0.15.2 app. The feed entry is a 512-pixel-tall splash (`splash.html`) that does not scroll. Play happens in expanded mode (`index.html`), opened from a real click so Reddit's request stays trusted.

The client is TypeScript and Preact, bundled with Vite, so the feed and play bundles stay small. The server is a Node/Express-style Devvit server with Redis. Daily kits are deterministic: the seed is `sproutgrid:v1:YYYY-MM-DD`, and any 60 consecutive UTC days never repeat a kit. There are 60 unique kits, and tests prove each one is solvable. Perfect scores are precomputed, so the live server never runs a solver.

Play works on phones and desktops, including a dark theme that follows the device, and a full keyboard path (arrows, Enter, R, F, U, 1-6, Esc). Daily records, streaks, and reports expire within 30 days. Because Devvit Web 0.15.2 has no account-deletion trigger, personal keys are also indexed so they can be cleaned up later.

Reddit features are wired in with the platform APIs: comments as the user, subscribe-to-subreddit, flair, snoovatars, scheduled posts, post and comment deletion cleanup, and Devvit Journeys telemetry.

### Challenges I ran into

The splash has to sell the whole day in a short, no-scroll feed card: name, date, today's plot, park progress, and a single Play button, with no wall of instructions.

Scoring had to be fair. The server rebuilds the board from placements and ignores any score the client sends, and every non-empty submit counts as one of the 25 daily tries.

Getting the first app listing onto developers.reddit.com also took an extra website step for a new developer account, after which a private upload could finish. I kept the app private, as the organizers asked, and playtested in a small test subreddit instead of publishing.

### Accomplishments that I'm proud of

- A complete daily loop that already runs on Reddit: splash, play, official score, result card, park, and tomorrow's countdown.
- 60 unique, solvable daily kits, each with a known perfect score and a clear rating.
- Reddit-native extras that stay optional: score comments as you, subscribe, flair, snoovatars, streaks, and a shared park the community unlocks together.
- Focused play. Hints drop away once you start planting, and the session ends on one result card instead of a stack of screens.
- A solid test suite (100 automated tests) covering scoring, kits, routes, streaks, flair, retention, and play.

### What I learned

A daily Reddit game has to make sense from the post itself. Judges and new players should not need a manual. I also learned how much the platform's own tools (comments, flair, scheduled posts, subscribe) help a puzzle feel like it belongs in a community, and how important it is to validate play on the server when the client cannot be trusted.

The 512-pixel splash taught me to cut hard: only the day's garden, a little community context, and one clear next step.

### What's next for SproutGrid

After the hackathon I would like to add more kits over time so the calendar stays fresh for longer than 60 days, and to keep polishing the park as the main shared ritual. If the game is later published (only after the hackathon, and only if I choose to), I would try it in more communities. None of that is in the build you are judging. The playable game is the daily puzzle as it runs today in the demo post.

---

## Images

Upload the six files in `submission/screenshots/`, in numbered order. See `submission/screenshots/NOTES.md`. Start with `01-splash-desktop.png`.

## Built-with one-liner (if a short tech summary is requested)

Devvit Web 0.15.2, TypeScript, Preact, Vite, Node, Redis, and Reddit APIs for comments, subscribe, flair, snoovatars, and scheduled posts.

## Short pitch (if a brief "about the project" box appears)

SproutGrid is a daily garden-packing puzzle for Reddit. Everyone gets the same 6x6 plot and the same six plants each UTC day. You rotate and flip the pieces to chase sun, water, and companion bonuses, then submit for an official score, a rating, and a place in the community park. Come back tomorrow for a new kit.
