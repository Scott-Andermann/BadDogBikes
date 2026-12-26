# Sourced by the TestFlight scripts. Each build and update is recorded as a testflight/* tag on
# origin, because EAS does not list local builds. The tag's message holds the runtime version.

runtime_version() {
  npx expo-updates runtimeversion:resolve --platform ios --workflow managed |
    node -e 'const v = JSON.parse(require("fs").readFileSync(0)).runtimeVersion; if (!v) process.exit(1); console.log(v)'
}

# record_shipped <build-N|update-TIME> <runtime version> <commit> [note]
# The app has already shipped by now, so a tag that cannot be saved is a warning, not a failure.
record_shipped() {
  local tag="testflight/$1" note=()
  if [ -n "${4:-}" ]; then note=(-m "$4"); fi # a second paragraph, so the runtime line stays whole
  if ! { git tag -a "$tag" -m "runtime=$2" ${note[@]+"${note[@]}"} "$3" &&
    git push -q origin "refs/tags/$tag"; }; then
    echo "testflight: shipped, but the tag $tag did not reach origin. Run: git push origin $tag" >&2
  fi
}

fetch_shipped() {
  git fetch -q origin 'refs/tags/testflight/*:refs/tags/testflight/*'
}

newest_shipped() {
  git for-each-ref --sort=-taggerdate --count=1 --format='%(refname)' refs/tags/testflight
}

shipped_runtime() {
  local tag
  tag=$(newest_shipped)
  if [ -n "$tag" ]; then git for-each-ref --format='%(contents)' "$tag" | sed -n 's/^runtime=//p'; fi
}

shipped_commit() {
  local tag
  tag=$(newest_shipped)
  if [ -n "$tag" ]; then git rev-parse "$tag^{commit}"; fi
}
