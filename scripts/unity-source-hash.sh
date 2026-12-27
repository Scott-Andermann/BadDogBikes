#!/usr/bin/env bash
# Prints one hash for the Unity sources: tracked and new files, not Library or other ignored output.
# Race.unity is left out because every build regenerates it from code.
set -euo pipefail

cd "$(dirname "$0")/.."
files() { git ls-files -co --exclude-standard unity/BadDogRace ':!unity/BadDogRace/Assets/Scenes/Race.unity' | while read -r f; do [ -f "$f" ] && echo "$f"; done; }
{ files; files | git hash-object --stdin-paths; } | git hash-object --stdin
