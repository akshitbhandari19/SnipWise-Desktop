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
bun run --cwd apps/agent-ui build
bundle="$repo_root/dist/SnipWise-$version"
rm -rf "$bundle"
mkdir -p "$bundle/www"
cp -a apps/agent-ui/dist/. "$bundle/www/"
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath \
  -ldflags="-s -w -H windowsgui \
    -X github.com/snipwise/agent/internal/app.Version=$version \
    -X main.releaseAPIURL=$SNIPWISE_RELEASE_API_URL \
    -X main.releaseGoogleClientID=$SNIPWISE_RELEASE_GOOGLE_CLIENT_ID \
    -X main.releaseGoogleClientSecret=$SNIPWISE_RELEASE_GOOGLE_CLIENT_SECRET" \
  -o "$bundle/SnipWise.exe" ./agent/cmd/snipwise-agent
echo "Release bundle: $bundle (run SnipWise.exe directly)"
