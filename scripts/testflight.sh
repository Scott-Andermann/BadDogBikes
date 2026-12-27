#!/usr/bin/env bash
# Builds the preview app on this Mac and uploads it to TestFlight.
set -euo pipefail

cd "$(dirname "$0")/.."
source scripts/shipped.sh
unset EXPO_PUBLIC_PADS # the on-screen pads are never shipped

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
runtime=$(runtime_version)
commit=$(git rev-parse HEAD)
note=""
if [ -n "$(git status --porcelain)" ]; then note="Built with uncommitted changes."; fi

stamp=unity/builds/ios/source-hash
if [ ! -f "$stamp" ] || [ "$(cat "$stamp")" != "$(bash scripts/unity-source-hash.sh)" ]; then
  echo "testflight: Unity sources changed, rebuilding the framework."
  scene=unity/BadDogRace/Assets/Scenes/Race.unity
  scene_was_clean=false
  if git diff --quiet -- "$scene"; then scene_was_clean=true; fi
  npm run unity:ios
  # Every Unity build regenerates the scene with new IDs. Do not leave that as a change.
  if $scene_was_clean; then git checkout -q -- "$scene"; fi
fi

ipa=build/testflight.ipa
mkdir -p build
rm -f "$ipa"
eas build --platform ios --profile preview --local --non-interactive --output "$ipa"
eas submit --platform ios --profile preview --path "$ipa" --non-interactive
number=$(unzip -p "$ipa" 'Payload/*.app/Info.plist' | plutil -extract CFBundleVersion raw -o - -)
record_shipped "build-$number" "$runtime" "$commit" "$note"
