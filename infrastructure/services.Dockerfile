FROM nginx:1.30-alpine-slim AS ingress
RUN apk upgrade --no-cache

FROM postgres:18-alpine AS database
# The stock entrypoint only needs `gosu postgres command ...` to drop root.
# Use Alpine's maintained privilege-drop utility instead of the bundled Go binary.
RUN apk upgrade --no-cache && apk add --no-cache su-exec \
    && grep -q 'exec gosu postgres ' /usr/local/bin/docker-entrypoint.sh \
    && sed -i 's/exec gosu postgres /exec su-exec postgres /' /usr/local/bin/docker-entrypoint.sh \
    && rm /usr/local/bin/gosu
