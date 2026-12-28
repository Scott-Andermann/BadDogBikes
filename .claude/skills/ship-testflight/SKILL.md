---
name: ship-testflight
description: Ships the latest Bad Dog Bikes code to TestFlight, as an EAS Update when the installed build can run it and as a local build when native or Unity code changed. Use when asked to ship, release, deploy or push to TestFlight or to the phone.
---

# Ship to TestFlight

`scripts/ship-testflight.sh` decides between an update and a build. Do not decide from the diff yourself.

## Steps

1. Ship `origin/master` unless the user names other code. With a clean checkout: `git fetch origin && git checkout --detach origin/master`. Never discard uncommitted work to get there: ask. For another branch or commit, check it out and add `--here` below.
2. Run `bash scripts/ship-testflight.sh --dry-run`. Tell the user what it chose and which commits are going out.
3. Run `bash scripts/ship-testflight.sh`, adding `--message "<what changed>"` in a few plain words. Asking to ship is approval to publish. A build takes a long time, especially when Unity changed, so run it in the background.
4. Report the result:
   - **Update:** close and reopen the app twice to get it.
   - **Build:** Apple processes it, then emails; install it from the TestFlight app.
   - **Nothing to do:** say so.

## External testers and the App Store

These need Apple's review, and a reviewer has no smart trainer. Follow [docs/app-review.md](../../../docs/app-review.md).

## If it fails

- The script names what is missing (submit variables, disk space, tools). Setup is in [docs/unity-build.md](../../../docs/unity-build.md). Ask before deleting anything to free space.
- `Runtime version calculated on local machine not equal to runtime version calculated during build`: `.easignore` and `fingerprint.config.js` disagree about which files count.
- A build log ends with a long encoded job containing signing credentials. Search the log; do not print or share its last lines.
