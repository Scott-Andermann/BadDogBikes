#!/usr/bin/env bash
# Compiles the local Swift modules (modules/*/ios) for the simulator, unsigned. Needs macOS, Xcode, CocoaPods and
# node_modules. The app itself needs UnityFramework, which CI can't build, so this builds only the modules' pods, from a
# copy of the project with Unity taken out. The copy and build output take about 2 GB and are deleted afterwards.
set -euo pipefail

cd "$(dirname "$0")/.."
export LANG=en_US.UTF-8 CI=1 EXPO_NO_TELEMETRY=1

work=$(mktemp -d "${TMPDIR:-/tmp}/ios-modules.XXXXXX")
trap 'rm -rf "$work"' EXIT
# -c clones instead of copying, so node_modules takes no extra disk.
cp -Rc package.json app.json app.config.js assets modules tooling node_modules "$work/"
cd "$work"

node -e '
  const fs = require("fs")
  const unity = ["@azesmway/react-native-unity", "./tooling/withUnityFramework"]
  const pkg = require("./package.json")
  delete pkg.dependencies[unity[0]]
  fs.writeFileSync("package.json", JSON.stringify(pkg))
  const app = require("./app.json")
  app.expo.plugins = app.expo.plugins.filter((plugin) => !unity.includes(plugin))
  fs.writeFileSync("app.json", JSON.stringify(app))
'
rm -rf node_modules/@azesmway/react-native-unity

npx --no-install expo prebuild --platform ios --no-install
(cd ios && pod install)

# A module Expo didn't link has no scheme, so it fails here rather than being skipped.
for dir in modules/*/ios; do
  podspec=$(echo "$dir"/*.podspec)
  scheme=$(basename "$podspec" .podspec)
  echo "Compiling $scheme"
  xcodebuild -quiet -workspace ios/*.xcworkspace -scheme "$scheme" -configuration Debug \
    -destination 'generic/platform=iOS Simulator' -derivedDataPath build \
    ARCHS=arm64 CODE_SIGNING_ALLOWED=NO COMPILER_INDEX_STORE_ENABLE=NO build
done
echo "The iOS modules compile."
