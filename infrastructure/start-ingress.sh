#!/bin/sh
set -eu
case "$WEB_ORIGIN$TRAEFIK_IP" in
  *[!a-z0-9./:-]*) echo "Invalid origin or proxy address" >&2; exit 1;;
esac
printf '%s\n' "$WEB_ORIGIN" | grep -Eq '^https://([a-z0-9-]+\.)+[a-z]{2,}$' ||
  { echo "WEB_ORIGIN must be https:// followed by your lowercase domain" >&2; exit 1; }
printf '%s\n' "$TRAEFIK_IP" | grep -Eq '^(10\.[0-9]{1,3}|172\.(1[6-9]|2[0-9]|3[01])|192\.168)(\.[0-9]{1,3}){2}$' ||
  { echo "TRAEFIK_IP must be a single private IPv4 address" >&2; exit 1; }
export PUBLIC_HOST="${WEB_ORIGIN#https://}"
mkdir -p /etc/nginx/realip.d
cat >/etc/nginx/realip.d/edge.conf <<EOF
set_real_ip_from $TRAEFIK_IP;
real_ip_header X-Forwarded-For;
real_ip_recursive off;
map \$realip_remote_addr \$wrong_edge { default 1; $TRAEFIK_IP 0; }
EOF
envsubst '$PUBLIC_HOST' < /etc/nginx/site.template |
  sed '/listen 3011;/a\        if ($wrong_edge) { return 403; }' > /etc/nginx/nginx.conf
nginx -t
exec nginx -g 'daemon off;'
