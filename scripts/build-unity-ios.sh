#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
repo_root="$PWD"
project="$repo_root/unity/BadDogRace"
build_root="$repo_root/unity/builds"
editor_version="$(awk '/^m_EditorVersion:/ { print $2 }' "$project/ProjectSettings/ProjectVersion.txt")"
editor="${UNITY_EDITOR:-/Applications/Unity/Hub/Editor/$editor_version/Unity.app/Contents/MacOS/Unity}"
proxy_source="$repo_root/node_modules/@azesmway/react-native-unity/unity/Assets/Plugins/iOS"
proxy_dest="$project/Assets/Plugins/iOS"

mkdir -p "$proxy_dest" "$build_root"
cp "$proxy_source/NativeCallProxy.h" "$proxy_source/NativeCallProxy.mm" "$proxy_dest/"
"$editor" -batchmode -quit -projectPath "$project" -buildTarget iOS \
  -executeMethod RaceBuild.ExportIOS -logFile "$build_root/ios-export.log"

xcodebuild -project "$build_root/ios-export/Unity-iPhone.xcodeproj" \
  -scheme UnityFramework -configuration Release -destination 'generic/platform=iOS' -quiet \
  -derivedDataPath "$build_root/ios-derived-data" CODE_SIGNING_ALLOWED=NO build

framework=UnityFramework.framework
mkdir -p "$build_root/ios"
rm -rf "$build_root/ios/$framework"
ditto "$build_root/ios-derived-data/Build/Products/Release-iphoneos/$framework" "$build_root/ios/$framework"
# Lets scripts/testflight.sh tell whether this framework is older than the Unity sources.
bash scripts/unity-source-hash.sh >"$build_root/ios/source-hash"
