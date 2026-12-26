#!/usr/bin/env bash
# Builds the preview app on this Mac and uploads it to TestFlight.
set -euo pipefail

cd "$(dirname "$0")/.."

fail() {
  echo "testflight: $*" >&2
  exit 1
}

env_file="$HOME/.appstoreconnect/env"
if [ -f "$env_file" ]; then source "$env_file"; fi

# Check what the upload needs before spending time on the build.
for name in EXPO_ASC_API_KEY_PATH EXPO_ASC_KEY_ID EXPO_ASC_ISSUER_ID; do
  [ -n "${!name:-}" ] || fail "$name is not set. Add it to $env_file (see docs/unity-build.md)."
done
[ -f "$EXPO_ASC_API_KEY_PATH" ] || fail "No API key file at $EXPO_ASC_API_KEY_PATH."
for tool in eas pod fastlane xcodebuild; do
  command -v "$tool" >/dev/null || fail "$tool is not installed."
done
free_gb=$(($(df -Pk . | awk 'NR==2 { print $4 }') / 1024 / 1024))
[ "$free_gb" -ge 12 ] || fail "Only ${free_gb} GB free. The build needs at least 12 GB."

npm ci --no-audit --no-fund

stamp=unity/builds/ios/source-hash
if [ ! -f "$stamp" ] || [ "$(cat "$stamp")" != "$(bash scripts/unity-source-hash.sh)" ]; then
  echo "testflight: Unity sources changed, rebuilding the framework."
  npm run unity:ios
fi

ipa=build/testflight.ipa
mkdir -p build
rm -f "$ipa"
eas build --platform ios --profile preview --local --non-interactive --output "$ipa"
eas submit --platform ios --profile preview --path "$ipa" --non-interactive
