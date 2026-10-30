#!/usr/bin/env bash
# Builds a local, unsigned installer from a prepared production bundle.
# No GitHub release, network upload, or signing key is touched.
set -euo pipefail
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
version="${SNIPWISE_RELEASE_VERSION:?set SNIPWISE_RELEASE_VERSION to the prepared bundle version}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.-][A-Za-z0-9.-]+)?$ ]] || { echo "Invalid release version" >&2; exit 1; }
bundle="$repo_root/dist/SnipWise-$version"
[[ -s "$bundle/SnipWise.exe" && -f "$bundle/www/index.html" ]] || { echo "Production bundle is missing; run scripts/package-windows-release.sh first" >&2; exit 1; }
bootstrapper="${SNIPWISE_WEBVIEW2_BOOTSTRAPPER:?set SNIPWISE_WEBVIEW2_BOOTSTRAPPER to the official Microsoft Evergreen bootstrapper .exe}"
[[ -s "$bootstrapper" ]] || { echo "WebView2 bootstrapper is missing" >&2; exit 1; }
iscc="${SNIPWISE_ISCC:-ISCC.exe}"
command -v "$iscc" >/dev/null || { echo "Inno Setup ISCC.exe is missing; install it locally and set SNIPWISE_ISCC" >&2; exit 1; }
command -v wslpath >/dev/null || { echo "Run this script from WSL on Windows" >&2; exit 1; }
output="$repo_root/dist/installer"
mkdir -p "$output"
"$iscc" "/DMyVersion=$version" "/DBundleDir=$(wslpath -w "$bundle")" "/DWebView2Bootstrapper=$(wslpath -w "$bootstrapper")" "/DOutputDir=$(wslpath -w "$output")" "$(wslpath -w "$repo_root/installer/SnipWise.iss")"
installer="$output/SnipWise-Setup-$version-x64.exe"
[[ -s "$installer" ]] || { echo "Installer compilation did not produce the expected file" >&2; exit 1; }
(cd "$output" && sha256sum "$(basename "$installer")" > "$(basename "$installer").sha256")
echo "Local unsigned installer: $installer"
echo "Checksum: $installer.sha256"
