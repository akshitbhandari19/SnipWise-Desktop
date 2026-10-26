#!/usr/bin/env bash
# Builds a SnipWise.exe that runs by double-click: the hosted API address and
# the Google Desktop OAuth client are baked in, and no local API, launcher
# script, or database credential is bundled. Values come from your
# environment and are never committed:
#   SNIPWISE_RELEASE_API_URL=https://snipwise-api.fly.dev
#   SNIPWISE_RELEASE_GOOGLE_CLIENT_ID=...apps.googleusercontent.com
#   SNIPWISE_RELEASE_GOOGLE_CLIENT_SECRET=...
#   SNIPWISE_RELEASE_VERSION=0.2.0   (optional)
set -euo pipefail
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"
: "${SNIPWISE_RELEASE_API_URL:?set SNIPWISE_RELEASE_API_URL to the hosted API (https://...)}"
: "${SNIPWISE_RELEASE_GOOGLE_CLIENT_ID:?set SNIPWISE_RELEASE_GOOGLE_CLIENT_ID}"
: "${SNIPWISE_RELEASE_GOOGLE_CLIENT_SECRET:?set SNIPWISE_RELEASE_GOOGLE_CLIENT_SECRET}"
case "$SNIPWISE_RELEASE_API_URL" in
  https://*) ;;
  *) echo "The release API must be https://" >&2; exit 1 ;;
esac
version="${SNIPWISE_RELEASE_VERSION:-0.2.0}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.-][A-Za-z0-9.-]+)?$ ]] || { echo "Invalid release version" >&2; exit 1; }
[[ "$SNIPWISE_RELEASE_API_URL" =~ ^https://[^/@[:space:]]+/?$ ]] || { echo "Release API must be a public HTTPS origin with no credentials or path" >&2; exit 1; }
case "$SNIPWISE_RELEASE_API_URL" in
  *localhost*|*127.0.0.1*|*0.0.0.0*|*.local|*.local/) echo "Release API cannot point to a local test server" >&2; exit 1 ;;
esac
[[ "$SNIPWISE_RELEASE_GOOGLE_CLIENT_ID" =~ ^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$ ]] || { echo "Invalid Google Desktop OAuth client ID" >&2; exit 1; }
if command -v bun >/dev/null 2>&1; then bun_cmd=bun
elif command -v bun.exe >/dev/null 2>&1; then bun_cmd=bun.exe
else echo "Bun is required to build the UI" >&2; exit 1
fi
"$bun_cmd" run --cwd apps/agent-ui build
bundle="$repo_root/dist/SnipWise-$version"
[[ ! -e "$bundle" ]] || { echo "Release bundle already exists: $bundle (choose a new version or move it yourself)" >&2; exit 1; }
mkdir -p "$repo_root/dist"
stage="$(mktemp -d "$repo_root/dist/.snipwise-release.XXXXXX")"
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage/www"
cp -a apps/agent-ui/dist/. "$stage/www/"
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -tags snipwise_release -trimpath \
  -ldflags="-s -w -H windowsgui \
    -X github.com/snipwise/agent/internal/app.Version=$version \
    -X main.releaseAPIURL=$SNIPWISE_RELEASE_API_URL \
    -X main.releaseGoogleClientID=$SNIPWISE_RELEASE_GOOGLE_CLIENT_ID \
    -X main.releaseGoogleClientSecret=$SNIPWISE_RELEASE_GOOGLE_CLIENT_SECRET" \
  -o "$stage/SnipWise.exe" ./agent/cmd/snipwise-agent
[[ -s "$stage/SnipWise.exe" && -s "$stage/www/index.html" ]] || { echo "Release bundle is incomplete" >&2; exit 1; }
if rg -a -q 'postgres(ql)?://|SNIPWISE_DATABASE_URL|neon\.tech' "$stage"; then
  echo "Release bundle contains a database-related string; inspect locally before packaging" >&2
  exit 1
fi
mv "$stage" "$bundle"
trap - EXIT
echo "Local production bundle: $bundle (portable, unsigned)"
