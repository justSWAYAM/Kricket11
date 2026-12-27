# Running Kricket11

Run commands from the repository root. Docker Desktop with Compose v2 is
sufficient for local development. The first startup restores the bundled
`infrastructure/cricket.dump` into an empty PostgreSQL volume. This includes
cricket data only. Each developer has a separate database.

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail 30 api web grid ingress
docker compose down
```

The web app is at http://localhost:3011 and API health at http://localhost:4011/health.
NGINX routes `/grid-live` to two dedicated Grid processes and other requests
to Next.js. See [Grid deployment and failover](grid-online.md#deployment).
`down` stops the stack but preserves PostgreSQL. `seed` and `migrate` are
one-shot jobs; exit code 0 is expected. The database has no host port.

## New machine

Use the startup command above. Compose provides local-only development
passwords on its internal network. For custom credentials, set `POSTGRES_PASSWORD`
and `API_PASSWORD` to different random hex values in a private `.env` before
first startup. Keep existing `.env` files for initialized volumes.

To override the bundled snapshot, place a trusted PostgreSQL 18 custom-format
dump at `data/cricket.dump` before startup. If `ipl.snapshot` already exists,
the seed skips restoration, including after a Git pull.

Alternative without a dump:

```sh
docker compose up -d db
docker compose build pipeline
docker compose run --rm pipeline python data-pipeline/ingest.py
docker compose run --rm pipeline python data-pipeline/international.py
docker compose run --rm pipeline python data-pipeline/catalog.py
docker compose build api web
docker compose up -d
```

`profiles.py` and `career.py` add optional enrichment. To publish catalog edits
to Compose, rebuild `pipeline` and run the catalog command above. Already
published daily puzzles keep the original values. `data/` is a cache and
snapshot exchange, not the database volume.

## Landing page

The stadium and cricket ball share one Three.js worker. The title and
controls are available immediately. Once the sky and first live frame are
ready, the doors slide apart and the same camera travels through the tunnel,
settles above the pitch and rises over the wicket on scroll. Reduced motion
starts at the resting camera position. Drag the floating ball or tap it to strike.

The `stadium-wide`, `stadium-square` and `stadium-tall` WebPs are fallback
views only, used if worker rendering is unavailable, stalls or loses its
context. `stadium-ribbon.webp` is the 4096 × 96 strip of 19 badges in
rotation order. Refresh these assets if the framing or badge lineup changes.
`tools/dusk.py` makes the sky.
The badges in `public/badges` are reduced copies of the original Cloudinary
images listed in the engine, so practice does not depend on the external CDN.
In Grid you can pick a square first or search directly. Up/down moves through
suggestions, Enter submits, arrows move among eligible cells, and Esc cancels.
Reduced motion skips continuous ball and team
rotation, the tunnel opening and Lenis smoothing. Without worker WebGL the
stadium and ball use local stills.
The stadium ribbon cycles through 10 IPL franchises and 9 international sides.
Grid uses random Easy boards and five daily Hard boards. Settings and the
countdown sit left of the board, with search below and round controls on the right.

Below the games, the Pavilion displays records based on the latest 500 results.
Perfect solo grids, Top 10 and completed Higher or Lower streaks of 10+ turn the corresponding
trophies gold. Call accuracy covers Higher or Lower and Daily. Swipe sideways
on phones to reach the two lockers. A dedicated worker renders the cabinet
in `apps/web/app/cabinet.ts` with OffscreenCanvas. Browsers without worker
WebGL use the local still. Lenis handles wheel scrolling across routes;
touch, nested controls and reduced motion use native behaviour. Compare
frame intervals on the same machine with `.venv/bin/python tools/scroll_profile.py`.
Run `.venv/bin/python tools/landing_profile.py` for three cold starts with
4× CPU throttling. It samples title opacity, the first live frame, camera arrival,
main-thread time over 50 ms per long task and worst animation-frame gap in
the first six seconds. These are local diagnostics, not field Web Vitals.

### Higher or Lower

The API builds a deterministic deck per IST edition from the same IPL career
rows as the rankings. `packages/game-engine/streak.js` filters to 30+ matches,
then applies a per-stat minimum (400 runs, 20 wickets, 20 sixes, 40 fours or
15 catches). At least one player must be featured or have 60+ matches.
Ties and ambiguous comparisons are excluded. A weighted draw without replacement
selects up to 96 pairs per metric and tier, with at most eight appearances per
player per pool. Editorial weights never decide an answer.

For the lower total divided by the higher total `r`, and the same ratio of
opportunities `w` (balls faced, legal deliveries bowled, or matches for catches),
the difficulty estimate is `0.74r + 0.16 min(w,1/w) + 0.10 clamp(2(w-1),0,1)`.
The final term rewards counterintuitive comparisons: the player with the lower
total had more opportunities. Tier boundaries are 0.44, 0.65 and 0.81. These
are hypotheses about difficulty, not measured probabilities of a correct answer.

At streak `s`, late-game odds are `2^((s-13)/4)`. Convert odds to a probability
and interpolate between `[60,30,9,1]` and `[6,20,43,31]` percent. Each draw
randomizes the tier and answer side, excludes the previous metric and avoids
players from the last eight and unordered pairings from the last 128 questions.
If exhausted, release the player restriction before the pair restriction.
`node tools/streak-balance.mjs` checks 40,000 draws on the current API;
`.venv/bin/python tests/audit.py` cross-checks the deck against PostgreSQL.

Live runs resume in the same browser tab and edition. Each comparison has six
seconds from presentation; the deadline survives reloads and tab changes.
The 850 ms correct-answer reveal is outside the next question's time.
A timeout or first miss records
`score` correct calls out of `score + 1` attempts. A legacy ten-round result
only contributes to best streak if all ten calls were right. Results sync as
offline practice history, not server-certified competitive scores. Sharing
renders a local 1080 × 1920 PNG. On HTTPS or localhost, supported browsers
offer image copy and native file sharing. The user picks the receiving app
and confirms the send. A download and a WhatsApp challenge link are also available.

The stadium is built in `apps/web/app/stadium.ts`; `tools/stadium.py` generates
leather grain. `tools/render.py` renders the game artwork using local Three.js, Chrome,
Playwright and Pillow. The shipped WebP files live in `apps/web/public`.
`apps/web/app/liquid-glass` contains the MIT-licensed Liquid Glass UI sources
from the `glass-button`, `glass-tabs` and `glass-switch` registries at
https://liquidglass.onemorethink.dev/r/. Shared segmented controls are in
`segments.tsx`; `games.css` supplies the mint theme and non-WebGL fallbacks.

## Accounts and progress

Open **Profile** to register or log in. Guests keep results on the device.
Signed-in practice results queue locally while offline and sync on reconnect,
reload or manual Sync. Import guest practice explicitly from Profile. Past guest Daily
results stay local. History and the displayed streak use the latest 500 results.
An active day means any recorded game, including a revealed Top 10. Practice
history is self-reported, not a competitive leaderboard.

### Player profiles

Guest avatar and team preferences stay in `profile:guest` in this browser.
Registration includes them. A first Google sign-in offers those choices as
defaults and asks for a unique username without creating a password. Returning
accounts load saved preferences from `/api/me`. Editing a password account's
username also changes its login name. Results are in the Results tab.

Run `.venv/bin/python tools/avatar_preview.py` to regenerate all five local
WebP portraits from the Three.js models for reduced motion and WebGL fallback.

### Enable Google OAuth

In Google Cloud, configure the OAuth consent screen and a **Web application**
client. Add test users if the app is in testing mode. Use this exact authorized
redirect URI: `http://localhost:3011/api/auth/google/callback`. Set the following
in the existing private root `.env` alongside the database passwords:

```dotenv
WEB_ORIGIN=http://localhost:3011
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_ADMIN_EMAILS=
```

Fill the two client values and run `docker compose up -d api web grid ingress`. Use the
exact configured origin, including scheme and port. Google login appears in
Profile when configured. Google accounts are keyed by the provider subject,
separate from username accounts. No provider access tokens are stored.
The OAuth unit test mocks the provider; verify actual consent in a browser.

### Admin

Open Admin from the header after signing in, or directly at `/#Admin` while
signed in. `GOOGLE_ADMIN_EMAILS` is an optional comma-separated allowlist for
verified Google addresses. For a local username, register first, then grant
admin from this project's terminal, replacing `your_username`:

```sh
docker compose exec db psql -U postgres -d cricket -c \
  "UPDATE app.\"Account\" SET admin=true WHERE username='your_username' RETURNING username"
```

Reload to see Admin. Set `admin=false` to revoke. The API database role has
column-level grants and a trigger (`account_admin_guard`) that rejects
`admin=true` inserts, so application users cannot promote themselves. The
panel shows account, player, open-room and daily Mystery Player counts; pauses
Grid, Online Grid, Top 10, Higher or Lower, Mystery Player or Daily; changes
Top 10's rotating metric; manages search aliases; and resolves feedback.
Pausing Daily also pauses Mystery Player. Pausing Online Grid blocks new room
admissions while paired games can finish. Admin actions are logged by account
ID and subject to a 30/minute limit. Settings affect newly loaded packs;
existing offline tabs keep their downloaded edition. Admin changes refresh the
current API process cache; the Compose setup runs one API replica.

## Live game data

**Daily challenge** resets at midnight IST. Win Mystery Player, fill a solo
Grid without hints, get 10/10 in Top 10 and make five consecutive correct
Higher or Lower calls. Either difficulty counts, and equivalent completed
practice runs count. Each game contributes at most once to the checklist,
computed from the current edition's results in history.

**Mystery Player** uses one daily target with 50+ IPL appearances and a
player profile. `GET /api/mystery` restores a run; `POST /api/mystery`
scores a single player ID. Each guess gets four comparison clues, including
the direction of the match-count difference. The API reveals the target only
after a correct guess or when the round runs out of guesses. The first guess
locks the limit (10, 20 or 100). After exhausting the limit, players can retry
the same target. The server serializes guesses per user and day, records an
account win once, and identifies guests by an HTTP-only cookie. Yesterday's
edition is kept to avoid consecutive identical targets. Older runs are removed
when a new puzzle is published; recorded wins stay in history.

The four inputs are cricket nationality (40), current IPL team (30), playing
role (55, or 30 for the other subtype within a role), and career IPL match
count (26 down to zero over a 100-match difference). When either current team
is unknown the other three weights are normalized to the full range. Only the
correct player scores 100. See `packages/game-engine/mystery.js`.

`database/editorial/mystery-players.json` is keyed by Cricsheet ID. It adapts
[iplt20players.com, IPL auction dataset v1, 16 Dec 2026](https://github.com/iplt20players/ipl-auction-dataset/tree/2aaa8e8a7bc3f4fba7f4c1851ec00512349bbb9a)
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Join `players.csv`
to `player_seasons.csv` by player_id for the 2027 contracts, excluding retired
and withdrawn records. Refresh this snapshot after roster changes. Wicketkeepers
are grouped with batsmen, bowlers use `bowling_kind`, and all-rounders use
their batting/bowling specialization. Older players have editorial roles and
nationalities from Grid and profile data, with national-side corrections for
players who switched teams. No past franchise is substituted for a missing one.
Run `.venv/bin/python tests/daily_challenge.py` against the local Compose
stack for a four-game mobile browser walkthrough.

`GET /api/games` returns one public practice pack. Per API process, concurrent
loads share one build and its serialized result through the IST day. ETags
allow revalidation without transferring the pack again. After publishing new
data, restart the API to refresh early. The client keeps a saved copy as
fallback and builds one Fuse.js index for game pickers. Grid input, placements,
hints, new boards and local multiplayer run in the loaded tab without network
access. Cloudinary images are preloaded; badges also show text codes. A cold
offline page load is not supported. Stats queries require a connection.
Practice answers are client-readable; never use practice scores as proof for
a competitive leaderboard.

`database/editorial/grid-nations.json` holds legacy game country labels by
Cricsheet ID (691 linked players plus editorial additions). Missing tags fall
back to recorded international teams. Game countries aren't legal citizenship.
`DQ` and `RPSG` are display codes for `DCH` and `RPS`. Hard metrics are tested
per franchise across the eight legacy teams; a qualifying stint and the
requested franchise can differ. A four-wicket haul here means exactly four.
The game engine checks that each generated board has a distinct-player solution.
Daily Top 10 uses all-time and season tables with 16 and 24 attempts respectively.

## Security, monitoring and deployment

For OCI and Dokploy use [the production Compose runbook](dokploy.md).

`docs/urls.json` is the complete HTTP, WebSocket, asset and monitoring
inventory with access rules and limits. Only the ingress publishes a public
port (`127.0.0.1:3011` locally); API, Grid, database and monitoring stay on
Docker networks or loopback.

- **Hosting and embedding:** the ingress returns 421 unless `Host` exactly
  matches the host derived from `WEB_ORIGIN`. WebSocket upgrades must match
  that origin, and browser POSTs require JSON plus a matching `Origin` over
  HTTPS. No CORS headers are returned. CSP `frame-ancestors 'none'` and
  `X-Frame-Options: DENY` block framing; `Cross-Origin-Resource-Policy:
  same-origin` blocks other sites from embedding images, fonts and workers.
  Cross-site subresource requests are rejected at the ingress. Public static
  files can still be copied by anyone who can view them; these controls stop
  framing, hotlinking and API/account use from another domain, not a
  determined static clone.
- **Abuse limits:** NGINX limits per client IP for the site (40r/s, burst 120,
  48 connections), API (12r/s, burst 40), auth (20r/m, burst 12) and
  WebSocket upgrades (10r/s, burst 30, 64 connections). Fastify applies a
  240/minute aggregate API limit plus route limits: registration 5/hour,
  login 20/min per IP and 10/min per username, profile/Google 20/min,
  sync 30/min, Mystery guesses 120/min, Chase 120/min including at most
  15 starts, feedback 5/min and admin actions 30/min. Ingress also caps
  aggregate dynamic traffic at 60/s, concurrent dynamic requests at 64,
  auth at 5/s and WebSocket upgrades at 30/s with at most 1,000 connections.
  Bodies are capped at 32 KiB with request timeouts; database queries time out
  at 3–7 seconds.
- **WebSockets:** `/grid-live` caps payloads at 1 KiB, disables compression,
  rejects binary and invalid messages, allows 30 messages/10s per socket,
  limits ping/pong controls, runs a heartbeat, bounds outbound buffering,
  limits password hashing concurrency and caps each gateway at 5,000 sockets.
  The Grid gateway trusts only the single ingress hop for client IP limits.
- **Accounts:** passwords use salted scrypt, sessions store only SHA-256
  digests in httpOnly SameSite=Lax `/api` cookies (Secure over HTTPS), and
  Google OAuth uses PKCE, state and nonce with verified email checks. Login and
  sync validate ownership against the session rather than trusting body IDs.
- **Headers:** CSP uses a per-request nonce in production with
  `frame-ancestors 'none'`; ingress adds X-Frame-Options, nosniff, referrer,
  CORP/COOP, permissions policy and HSTS, hides Next server headers, and
  disables error-detail leakage while logging server failures.

Start Prometheus and Grafana alongside the stack:

```sh
docker compose -f compose.yaml -f compose.monitoring.yaml up -d --build --wait
```

Prometheus scrapes `api:4011/metrics` and every Grid replica through Docker
DNS; Grafana loads the provisioned **Kricket11 · Operations** dashboard and
alerts. Both UIs bind to localhost only: Prometheus at
http://127.0.0.1:9090 and Grafana at http://127.0.0.1:3012 (user `admin`,
password from `GRAFANA_PASSWORD_FILE`, default
`~/.config/cricket11/grafana-password`). Anonymous access and signup are off.
`/metrics` endpoints must remain on the private network; never proxy them
publicly.

For a production host, create `.env` from `.env.example` with random
`POSTGRES_PASSWORD` and `API_PASSWORD`, the real `WEB_ORIGIN` (no trailing
slash, e.g. `https://kricket11.example`), optional Google credentials and an
absolute `GRAFANA_PASSWORD_FILE` outside the repository. Put TLS and DDoS
protection in front—Caddy/Nginx/ALB or Cloudflare Tunnel—forwarding the
original `Host` to `127.0.0.1:3011`. If the TLS proxy is on another private
address, mount a file under `/etc/nginx/realip.d/` with only that trusted
address (`set_real_ip_from <proxy-ip>; real_ip_header X-Forwarded-For;
real_ip_recursive on;`) so limits still see the real client IP. Never trust
headers from the public internet. Keep ports 4011, 9090 and 3012 private
(remove the API loopback publish in production if unused), expose only 80/443
and SSH, run `docker compose -f compose.yaml -f compose.monitoring.yaml up -d
--build --wait`, create an operator admin via SQL or `GOOGLE_ADMIN_EMAILS`, and
back up with `pg_dump` before launch. Verify `/`, `/api/me`, a WebSocket room
and the Grafana dashboard after DNS/TLS changes.

## Ownership

- `apps/web`: Next.js frontend with a same-origin API proxy.
- `apps/api`: Fastify + TypeScript. `GET /players?q=Kohli` searches
  IPL names and aliases in the server-side career directory.
- `packages/game-engine`: reusable day and weighted non-tie selection rules.
- `database/prisma`: Prisma owns `app` only. Use reviewed migrations. The
  cricket schemas and views are owned by `database/sql` and `data-pipeline`.
- `apps/explorer/web`: source for the separate offline explorer.
  Its `IPL Explorer.html` artifact and the original `.pgdata` directory remain
  at the root. Local Python uses this socket database unless `CRICKET_DATABASE_URL`
  is set. Compose uses a separate volume, initialized only once. Replacing the
  dump does not update a running database.

To create a new seed from the **running local socket database**, use a PG18
`pg_dump` on PATH. Keep live backups separate; the following seed excludes `app`.

```sh
pg_dump -h "$PWD/.pgdata" -p 5432 -d postgres -Fc --no-owner --no-privileges \
  -n ipl -n international -n editorial -n legacy -f data/cricket.dump
```

Back up the live database, including the application records:

```sh
docker compose exec -T db pg_dump -U postgres -d cricket -Fc > "data/live-$(date +%Y%m%d-%H%M%S).dump"
```

## Checks

Use Node 24 (`nvm use`) and Python 3.13 for development.

```sh
npm ci
npm run build
npm test
PYTHONPATH=data-pipeline .venv/bin/python tests/test_international.py
.venv/bin/python tests/test_explorer.py
.venv/bin/python tests/landing.py
.venv/bin/python tests/live_games.py
.venv/bin/python tests/accounts.py
python3 tests/audit.py
node tests/load.mjs
```

The last five commands require the local Compose stack. `accounts.py` creates
and removes a temporary local test user and feedback record. `load.mjs` tests
80 warm requests at concurrency 8 per endpoint directly against Fastify.
Explorer tests require the generated offline file, Playwright for Python and
Chrome. To hot-reload the frontend with the Docker API running, `npm run dev:web`
uses port 3000. Host-side Prisma commands and the local API require an explicit
`DATABASE_URL`; prefer the Compose migration job for the Docker database.
