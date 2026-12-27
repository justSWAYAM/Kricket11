#!/bin/bash
# Installed as kricketops on the VM, not executed from incoming releases.
set -euo pipefail
umask 077
base="$HOME/releases"
repo="$base/source.git"
exec 9>"$base/deploy.lock"
flock -n 9 || exit 0
git --git-dir="$repo" fetch -q --no-tags origin \
  refs/heads/main:refs/remotes/origin/main \
  refs/heads/production:refs/remotes/origin/production
sha=$(git --git-dir="$repo" rev-parse refs/remotes/origin/production)
[[ "$sha" == "$(git --git-dir="$repo" rev-parse refs/remotes/origin/main)" ]] || exit 0
[[ "$(readlink "$base/current" || true)" != "$sha" ]] || exit 0
[[ ! -e "$base/$sha.failed" ]] || exit 0
dir="$base/$sha"
mkdir -p "$dir"
umask 022
git --git-dir="$repo" archive "$sha" .dockerignore package.json package-lock.json \
  prisma.config.ts compose.dokploy.yaml infrastructure apps/api apps/web database packages |
  tar -x -C "$dir"
umask 077
cd "$dir"
ln -sfn "$HOME/kricket11/.env" .env
ln -sfn "$HOME/kricket11/edge.yaml" edge.yaml
compose() { sudo -n docker compose -p kricket11 "$@"; }
origin=$(sed -n 's/^WEB_ORIGIN=//p' .env)
[[ "$origin" == https://* ]]
trap 'touch "$base/$sha.failed"; echo "Deployment failed: $sha" >&2' ERR
compose config -q
compose build --pull
sudo -n /usr/local/sbin/kricket-backup
sudo -n /usr/local/sbin/kricket-edge
compose up -d --no-build --wait --wait-timeout 180
for page in / /api/games /sitemap.xml; do
  curl --fail --silent --show-error --max-time 15 --retry 3 --retry-all-errors \
    --resolve "${origin#https://}:443:127.0.0.1" "$origin$page" -o /dev/null
done
ln -sfn "$sha" "$base/current"
echo "Healthy release: $sha"
