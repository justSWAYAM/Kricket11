# Kricket11 launch: Oracle Cloud + Dokploy

Use [Dokploy Self-hosted → Open source](https://dokploy.com/pricing) on the
same VM. No paid Dokploy Cloud, Connect or Enterprise subscription is needed.
Use **Docker Compose** with `compose.dokploy.yaml` at the repo root. The default
`compose.yaml` is the local development stack. The production file has no
published host ports or default passwords. It builds from the Git checkout,
restores the bundled cricket snapshot on first boot, then applies migrations.
It does **not** copy the local user database. Never commit a live backup.

## 1. Host

- Check the [OCI Always Free allowance](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
  in the tenancy's home region before creating a VM. Start with a single
  Always Free eligible **VM.Standard.A1.Flex, 2 OCPUs, 12 GB**, Canonical
  Ubuntu 24.04 LTS ARM64, a 100 GB boot volume at default performance and
  one ephemeral public IPv4 in a public subnet. Confirm the free allocation
  is unused: 200 GB of boot and block volumes combined across the tenancy.
  Skip extra volumes, managed databases, load balancers and paid monitoring.
  Use an existing domain or a free DNS hostname you control for Let's Encrypt.
- Free capacity may be unavailable. Oracle can reclaim idle instances. A
  single VM is not highly available. Keep backups outside the VM. Set usage
  alerts, check actual costs and stay on the free account. If capacity is
  unavailable try another availability domain in the home region or retry later.
- In the OCI security lists **and** NSGs, check IPv4 and IPv6. Allow inbound
  TCP 80/443 for Traefik and SSH only from your management IP or VPN. Use
  SSH keys; keep a working recovery session while changing SSH rules. No
  public Dokploy dashboard, Docker API, Swarm, database, metrics, Grid, app
  or admin ports. Check published Docker ports as well as the host firewall.
- Install the supported ARM64 release using the [Dokploy hardening guide](https://docs.dokploy.com/docs/core/guides/production-hardening).
  Restrict the panel to VPN/SSH tunnel or an authenticated management edge,
  enable MFA and OS security updates. Keep Docker and Traefik patched.
  App limits cannot protect a saturated network link. Use an encrypted
  offline backup on your own device or stay within free storage quotas.

## 2. Configure the release

1. Use a reviewed Git commit, root build context and `compose.dokploy.yaml`.
   Use a stable project name so subsequent deployments retain the named
   `pgdata` volume. Do not enable automatic volume deletion. Build on the
   ARM64 host; on a small host set `COMPOSE_PARALLEL_LIMIT=1` for builds.
2. Under [Domains](https://docs.dokploy.com/docs/core/docker-compose/domains),
   associate **only `ingress`, container port `3011`, path `/`**, no strip,
   HTTPS with Let's Encrypt and HTTP-to-HTTPS redirect. Use one canonical
   hostname and redirect other names at the edge. Point the A record to
   the server. Only add AAAA when IPv6 routing and firewall are tested.
3. Use **Preview Compose**. Keep the project-scoped networks; only ingress
   should join the external Traefik network. Do not auto-attach every service
   to a shared network. The database must remain on `storage` only. Check
   that the preview preserves the YAML anchors and that the checkout contains
   `infrastructure/cricket.dump`, `seed.sh`, `start-ingress.sh`, `nginx.conf`.
4. Find the private IPv4 of Traefik on the network it shares with `ingress`:

   ```sh
   docker inspect dokploy-traefik --format '{{range $name,$net := .NetworkSettings.Networks}}{{$name}} {{$net.IPAddress}}{{println}}{{end}}'
   ```

   Use that **one IP**, not a subnet, public address or Docker gateway.
   If the proxy changes IP, update the setting and recreate ingress; a
   mismatch intentionally returns 403. Keep Traefik forwarded headers in
   secure mode. This configuration assumes a single trusted final proxy
   that appends the actual client IP. For a CDN, restrict direct origin
   traffic to that provider, configure its maintained trusted IP ranges at
   Traefik and verify client identity again. Never trust arbitrary forwarded
   headers. Do not log request queries, cookies or OAuth codes in Traefik.
5. Set these values in Dokploy's private environment editor, not Git:

   | Variable | Production value |
   | --- | --- |
   | `WEB_ORIGIN` | `https://your-real-domain` in lowercase, no path or trailing slash |
   | `TRAEFIK_IP` | Exact private IPv4 from step 4 |
   | `POSTGRES_PASSWORD` | New `openssl rand -hex 32` output |
   | `API_PASSWORD` | Separate `openssl rand -hex 32` output |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Both or neither; use a production OAuth client |
   | `GOOGLE_ADMIN_EMAILS` | Optional, only verified operator accounts, comma separated |

   Keep the DB secrets stable across deploys; changing the Postgres env var
   does not change an initialized database password. For OAuth update the
   consent screen to **Kricket11**, register the exact HTTPS origin and
   `https://your-real-domain/api/auth/google/callback`. Check branding and
   publish the privacy notice and account support contact before public signup.
   Password accounts currently have no self-service reset or email endpoint.

## 3. Go-live checks

- In Dokploy confirm seed and migrate exit 0, and DB, API, Grid, web and
  ingress become healthy. Inspect bindings with `docker ps`. On the real
  domain verify the certificate, HTTP redirect, host and security headers,
  and that `/health` and `/metrics` do not serve backend data. Use two
  distinct client networks and check that API rate-limit counters are
  independent. Verify a private Grid room over `wss`, account login/logout,
  OAuth and a timed Chase round. Do not run abuse tests on the live domain.
- Before exposing a new release, run the normal build and tests in staging.
  Run `python tests/deployment.py` to validate the production manifest.
  On the local Compose stack run `npm test`, `python tests/landing.py`,
  `python tests/accounts.py`, `python tests/daily_challenge.py`,
  `python tests/grid_online.py`, `node tests/chase-live.mjs`, and finally
  `python tests/security.py` (uses local-only DB fixtures and rate counters).
  Run `npm audit --omit=dev`, scan each final image and review outstanding
  dependency and OS advisories. Rebuild after patching. Keep one API replica
  until the process-local rate counters have shared storage.
- At the edge monitor 429, 5xx and upstream timeouts; on the host alert on
  restarts, OOM kills, CPU, disk, DB pool saturation and failed backups.
  Measure latency and memory at expected concurrency on **staging** before
  increasing limits. The configured ceilings are not a traffic benchmark.
- Schedule encrypted **off-host** PostgreSQL backups at least daily and
  before every migration, with access restricted to operators. Use Postgres
  18 `pg_dump -Fc` for `cricket`, retain the API role/permissions separately
  and test a restore on an isolated database using `pg_restore --exit-on-error`.
  Keep Dokploy secrets/configuration backed up separately. Restore drills
  must verify login, game data and migration history. For rollback use the
  previous reviewed release and a compatible schema; restore into a separate
  volume if needed. Never run `down -v` on production.

## 4. Search and sharing

Run `WEB_URL=https://your-real-domain python tests/discovery.py` with Chrome
and Playwright. Check all eight URLs, the preview image, links and canonical
host. Verify the domain in Google Search Console and Bing Webmaster Tools,
submit `/sitemap.xml` to both, and inspect `/cricket-grid` and `/mystery-player`
first. Check search referrals, impressions and CTR by game after launch.
Keep rules, dataset coverage, source attribution and update dates accurate.
The pages supply visible answers and structured data for search and answer
engines; inclusion, citations and rankings are up to those services.
