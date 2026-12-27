# Kricket11 on Google Cloud

On the deployment Mac, use `ssh kricket11`. The alias pins the server key
and uses the dedicated laptop key. The VM accepts only `kricketops` and
the single public key in `/etc/ssh/kricket11.pub`. Console SSH is disabled
by this policy. Keep the private key off Git and protect the Google account
with MFA: cloud administrators can still change or recover the VM.

The dashboard is private. On the Mac, run
`ssh -N -L 127.0.0.1:13000:127.0.0.1:3000 kricket11` and open
`http://127.0.0.1:13000`. Stop the tunnel with Ctrl+C.

The site uses Docker Compose from `~/kricket11` and Dokploy's Traefik.
The VM's private `.env` selects `compose.dokploy.yaml` and `edge.yaml`.
Do not deploy a second copy from the dashboard. Only the ingress is on
`kricket11-edge`. If a Dokploy upgrade recreates Traefik, run
`sudo systemctl start kricket-edge` to reattach its fixed private address.

GitHub Actions verifies the build, database migrations and tests. Only the
latest passing `main` advances `production`. Do not push directly to that
branch. Anyone who can change `main` or deploy workflows must be trusted
as a server administrator. The VM uses a repository-only read key and a
systemd timer to fetch both branches every two minutes. It requires the
same commit on both. The installed `~/releases/release.sh` is updated
manually. It builds before switching, backs up, then checks HTTPS and the
API. GitHub success means promoted, not necessarily live.

Check `journalctl -u kricket-release` and `readlink ~/releases/current`.
After a failure, inspect logs before removing `~/releases/<sha>.failed`
to retry. Roll back by reverting on `main` after checking database schema
compatibility. For an emergency pause, `sudo systemctl stop kricket-release.timer`.
Keep `~/kricket11/.env` and `edge.yaml` private and in place.

On the VM:

```sh
cd "$(readlink -f ~/releases/current)"
sudo docker compose ps -a
sudo docker compose logs --tail 50 api web ingress
sudo /usr/local/sbin/kricket-backup
```

The nightly database dump runs at 21:21 UTC and retains seven days on the
VM. Copy a backup to the Mac before replacing the VM or changing the schema:

```sh
umask 077
ssh kricket11 'sudo /usr/local/sbin/kricket-backup && sudo cat /var/backups/kricket11/$(date -u +%F).dump' > "$HOME/kricket11-$(date +%F).dump"
```

When moving to a domain, point its A record at the current external IP.
Change both host rules in `edge.yaml` and `WEB_ORIGIN` in `.env` together,
then run `sudo docker compose up -d --wait`. Update the Google callback
if used. Verify HTTPS, Grid, cookies and the sitemap before sharing the URL.
An ephemeral IP can change after a VM stop/start. Check the trial expiry in
Billing; the VM does not extend the trial period.
