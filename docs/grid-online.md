# Online Grid

Open **Grid → Online rooms**. Create an open or password-protected room, or join
by ID or from the list. Both types are listed. The host is X. A three-second
countdown starts when O joins. Each player has a separate clock (30–240s,
default 150s each). Only the current player's clock runs; unused time carries
over to their next turn. Three in a row wins; a full board without a line is a draw.
Running out of time or forfeiting loses the game. First to two wins takes
the series; draws award no points. Request and accept a rematch to play a
new board with fresh clocks and the other player starting. After a series
win, accepting another rematch resets the score. Leaving closes rematches.
Reloading the same tab restores the seat. Disconnects do not pause the clock.

## Deployment

Compose runs NGINX on localhost:3011. Normal requests go to Next.js. New
`/grid-live` connections go directly to the least-connected Grid process
with shared counters across NGINX workers. Two replicas run by default.
Docker DNS is re-resolved every 5s. A disconnected tab can resume through
either replica. The ordinary API runs with `GRID_EXTERNAL=true`; the Grid
processes use the same image with a separate entry point and no OAuth secrets.
Each gateway fetches `/games` for admission and rematches, revalidating via ETag at most
once per second during normal operation. Existing games can continue during
a catalog outage. Scale with `docker compose up -d --no-deps --scale grid=3 grid`.
Check the database connection budget first; subsequent ordinary `up` commands
can restore the default count.

Ingress accepts up to 64 simultaneous Grid connections per observed source
address and 10 upgrades/second with a burst allowance of 30. These are local
defaults. A NAT or another proxy may collapse many players to a single address.
At the public edge enforce limits against the actual client IP, trusting
forwarded addresses only from explicitly configured proxy networks.

Outside Compose, apply `npm run migrate` with the migration role. The API
includes Grid by default. Set `API_ORIGIN` at web build time and runtime (default
`http://127.0.0.1:4011`). Set API `WEB_ORIGIN` to the exact public browser
origin. Use HTTPS/WSS in production. Forward WebSocket upgrades, preserve
Origin, and allow idle intervals over 30 seconds. No affinity is needed.

## Consistency and limits

* PostgreSQL holds one row per room. A conditional UPDATE claims the only guest
  seat. Each accepted move compares the revision and checks database time.
  Revision 0 waits. Revisions increase across boards; `turn` identifies the
  running clock. Moves freeze that bank in milliseconds and set the opponent's
  deadline atomically. Frozen cell eligibility survives data refresh.
  Neither answers, password digests nor seat digests appear in snapshots.
* Gateways keep a local room-to-socket index. After a join, move, leave or
  timeout commits, queue the public room ID. Every 20ms each gateway can send
  one batch of up to 500 IDs through `pg_notify`. A dedicated `LISTEN` session
  on each replica filters IDs to locally watched games. The next 20ms sync
  pass fetches changed versions in batches of 500. Revisions suppress duplicates.
  The signal is only a hint: dropped signals, including a crash between commit
  and publish, are repaired by sweeping versions every 2s. While the listener
  reconnects with backoff, sweeps run every 250ms. Reconcile after subscribing.
  No per-second clock broadcasts. The client derives time from database timestamps.
* Timeout workers claim up to 500 due rows per pass using `SKIP LOCKED` so
  replicas can divide work during simultaneous expiry. Even when the queue
  lags, SQL rejects late moves. The first lobby page shares a 250ms cache per
  replica for automatic reads. Manual Refresh bypasses it. A listing can go
  stale; the database decides who joins.
  Waiting leases refresh every 15s and expire after 45s without renewal or
  10 minutes total. Paired rows expire 10 minutes after the latest board starts. Heartbeats
  detect broken connections; a new socket resumes with a tab-scoped UUID.
* Budget 8 room connections and 1 session-affine listener per Grid gateway
  (direct PostgreSQL or session pooling, not transaction pooling), plus 8
  Prisma connections per ordinary API replica. At 256 queued room pool requests the gateway rejects new commands
  with a retry message (resumes close with 1013 for automatic backoff).
  The 5,000-socket ceiling and 500 upgrades/second are admission limits, not
  throughput guarantees. Four concurrent scrypt operations per gateway bound
  password memory; excess attempts get a retry message. Frame limit: 1 KiB.
  Review replica CPU, database pool wait, gateway errors, disconnects, and
  p95 remote move delay under expected traffic before increasing limits.
  The primary database is shared; more gateways also increase read traffic.

## Verification

### Decision for 2,000 concurrent players

Keep PostgreSQL for state and change notifications. Two dedicated gateways
handled the target workload without a broker. Reconsider Redis for notification
routing if profiling shows fan-out or notification contention causing sustained
delivery delays. Redis would not fix shared-IP limits, password hashing
saturation or a shortage of database connections.

The isolated Docker run (2026-12-22, Docker Desktop with 10 CPUs and ~8 GB
available) used NGINX, two gateway containers, PostgreSQL 18 with synchronous
commit, and a snapshot of the real player catalog served over HTTP. All 2,000
WebSocket upgrades succeeded (1,000 per gateway). All 1,000 matches reached
a nine-move draw without unexpected disconnects. 10% were password protected.
Room setup p95 was 116ms. Delivery to **both** players across 9,000 moves
was 24ms median, 45ms p95 and 55ms p99. The test ramps 20 pairs at a time,
sends batches of 100 moves, and pauses 4.5s between turns. It is a short
local capacity check, not a TLS, Internet, all-at-once or endurance test.
Only the isolated ingress raises per-IP limits for the single generator.

To reproduce, start the regular API on localhost:4011 and use a fresh
temporary directory shared with Docker. Run from the repository root:

```sh
export GRID_CATALOG="$(mktemp -d)/games.json"
curl -fsS http://localhost:4011/games -o "$GRID_CATALOG"
docker compose build api
docker compose -f tests/grid-capacity.yaml up -d --wait
node tests/grid-capacity.mjs
docker compose -f tests/grid-capacity.yaml logs grid
docker compose -f tests/grid-capacity.yaml down -v
```

### Direct gateway checks

Use a **disposable** PostgreSQL database with schema `app`, role `cricket_api`
and the grid rooms migration applied. The test manipulates deadlines and runs
normal cleanup. Set `GRID_TEST_DATABASE_URL` to its connection URL:

```sh
GRID_LOAD_PAIRS=1500 node --experimental-strip-types --test tests/rooms.test.ts
.venv/bin/python tests/grid_online.py
```

On a disposable local Compose stack with two gateways,
`GRID_TEST_FAILOVER=1 .venv/bin/python tests/grid_online.py` stops one
Grid container mid-match, checks browser reconnect, verifies both boards
and completes the match on the survivor before restarting the stopped gateway.

The first command starts two Fastify instances sharing the database and uses
synthetic players. It ramps open rooms in batches of 50, then plays five
alternating moves per game in groups of 100, verifying both boards. It reports
first-move p95 and overall delivery p95/p99, with a local p95 target below
250ms for 100+ rooms. It also tests an unannounced deletion. It is a short local check,
not a sustained proxy, password burst or failover benchmark. The browser test
uses the running stack (`WEB_URL`, default `http://localhost:3011`).

Local measurements, 2026-12-22 (two Fastify instances in one Node process,
PostgreSQL 18 on the same machine, direct loopback WebSockets):

| Delivery design | Rooms | First move p95 | All moves p95 / p99 |
| --- | ---: | ---: | ---: |
| Original 250ms sweeps | 1,500 | 265ms | Not measured |
| Batched signals + recovery | 1,500 | 72ms | 58ms / 72ms |
| Batched signals + recovery | 2,500 | 57ms | 57ms / 62ms |

These are individual runs with different machine load, not a scaling curve.
The 2,500-game run took about 25s including setup; the 5,000 player sockets
were simultaneous only after ramp-up. It verified 12,500 moves, sent in
groups of 100, not 12,500 simultaneous writes.

Design references: [Fastify WebSocket example and lifecycle](https://github.com/fastify/fastify-websocket),
[ws heartbeat example](https://github.com/websockets/ws#how-to-detect-and-close-broken-connections),
[PostgreSQL concurrent UPDATE semantics](https://www.postgresql.org/docs/current/transaction-iso.html),
[DBOS on notification contention](https://www.dbos.dev/blog/postgres-listen-notify-scalability)
and [Cloudflare's multiplayer room coordination example](https://github.com/cloudflare/workers-chat-demo).

## Research and trade-offs

* [Emil Bui's multiplayer write-up](https://medium.com/@dragonblade9x/making-a-multiplayer-web-game-with-websocket-that-can-be-scalable-to-millions-of-users-923cc8bd4d3b)
  and [deployment project](https://github.com/emilebui/GBP_Deploy): split
  [WebSocket ingress](https://nginx.org/en/docs/http/websocket.html) from
  frontend routing, independently scale game processes and externalize match
  state. The article's million-user claim is a design goal, not a benchmark.

* [PostgreSQL LISTEN](https://www.postgresql.org/docs/18/sql-listen.html) and
  [NOTIFY](https://www.postgresql.org/docs/18/sql-notify.html): subscribe before
  reading, send keys only. [DBOS](https://www.dbos.dev/blog/postgres-listen-notify-scalability)
  describes why batching outside the write transaction avoids tying every
  game commit to the notification queue. PostgreSQL still fans each batch out
  to all listeners. Track `pg_notification_queue_usage()` and gateway CPU.
* [PostgreSQL UPDATE](https://www.postgresql.org/docs/18/sql-update.html):
  bounded ordered work queues. [node-postgres](https://node-postgres.com/apis/pool):
  pool queue pressure. [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html):
  validate origins and commands, bound payloads and buffered output, rate-limit.
* [Socket.IO room adapters](https://socket.io/docs/v4/redis-adapter/) and
  [Redis sharded Pub/Sub](https://redis.io/docs/latest/develop/pubsub/):
  consider per-room subscriptions when measured fan-out across replicas becomes
  the bottleneck. Redis would add another service and still needs recovery for
  missed messages. No Redis dependency today.
* [Grafana WebSocket metrics](https://grafana.com/docs/k6/latest/using-k6/metrics/reference/)
  and [soak testing](https://grafana.com/docs/k6/latest/testing-guides/test-types/soak-testing/):
  before a public launch, ramp through the actual TLS ingress, hold traffic
  for hours, measure connection failures, delivery tails, memory and DB waits,
  and exercise rolling restarts and network interruptions.

### Operational checks

Read `Grid gateway totals` in the API logs once a minute. `sockets`,
`watchedRooms` (including finished games still open), `listener`, `poolSize`
and `queued` are current values per gateway. `poolPeak` is the largest queue
observed at command admission. `accepted`, `moves`, `timeouts`, `overload`,
`rateLimited` (frame policy) and `errors` are cumulative since process start.
Investigate growing queues, sustained listener disconnects or rising overload
counts before adding replicas. Account for other applications and reserve
database connections for maintenance.

### Search log

Original searches:

* `official websocket multiplayer rooms scaling authoritative server Cloudflare Durable Objects websocket hibernation alarms multiplayer example`
* `PostgreSQL LISTEN NOTIFY websockets scaling blog real time github postgresql.org notifications commit order`

Follow-up searches:

* `OWASP WebSocket security cheat sheet connection limits rate limiting message flood heartbeat backpressure site:cheatsheetseries.owasp.org`
* `scaling websocket rooms Redis pub sub at most once disconnection socket.io adapter sharded redis docs official`
* `site:postgresql.org SELECT FOR UPDATE SKIP LOCKED queue multiple consumers PostgreSQL batch UPDATE LIMIT docs`
* `websocket games load testing concurrent users soak spike metrics p95 site:grafana.com k6 websocket`

The 20ms batch intervals, 2s reconciliation interval, room lease length,
pool limits and performance target are application choices, not guarantees
or settings prescribed by those references.
