#!/usr/bin/env bash
# Sends the latest code to TestFlight: an EAS Update if the installed build can run it, else a build.
#   --dry-run         say what would happen, and publish nothing
#   --here            ship this checkout even if it is not origin/master
#   --message "..."   the update's message (default: the last commit's subject)
set -euo pipefail

cd "$(dirname "$0")/.."
source scripts/shipped.sh
unset APP_VARIANT # it would select the development app
unset EXPO_PUBLIC_PADS # the on-screen pads are never shipped

fail() {
  echo "ship: $*" >&2
  exit 1
}

dry_run=false
here=false
message=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) dry_run=true ;;
    --here) here=true ;;
    --message)
      message="${2:?--message needs a value}"
      shift
      ;;
    *) fail "Unknown option: $1" ;;
  esac
  shift
done

[ -z "$(git status --porcelain)" ] || fail "There are uncommitted changes. Commit or remove them first."
head=$(git rev-parse HEAD)
if ! $here; then
  git fetch -q origin master
  [ "$head" = "$(git rev-parse origin/master)" ] ||
    fail "This checkout is not the latest origin/master. Check it out, or pass --here to ship this one."
fi

npm ci --no-audit --no-fund
runtime=$(runtime_version)
fetch_shipped
last_runtime=$(shipped_runtime)
last_commit=$(shipped_commit)

if [ "$runtime" != "$last_runtime" ]; then
  action=build
  echo "ship: build. Runtime version ${runtime:0:12} differs from the last build's (${last_runtime:0:12})."
elif [ "$head" = "$last_commit" ]; then
  echo "ship: nothing to do. ${head:0:7} is already on TestFlight."
  exit 0
else
  action=update
  echo "ship: update. The last build can run these changes (runtime version ${runtime:0:12})."
fi
git log --oneline "$last_commit..$head" 2>/dev/null | head -20 || true
if $dry_run; then exit 0; fi

if [ "$action" = build ]; then
  npm run testflight # records what it uploaded
else
  [ -n "$message" ] || message=$(git log -1 --format=%s)
  npm run testflight:update -- --message "$message" --non-interactive
  record_shipped "update-$(date -u +%Y%m%d-%H%M%S)" "$runtime" "$head"
fi
