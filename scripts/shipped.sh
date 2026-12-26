# Sourced by the TestFlight scripts. Remembers on this Mac what TestFlight last got, because EAS does
# not list local builds. It lives outside the repo so every worktree reads the same record.
shipped_record="$HOME/.appstoreconnect/baddogbikes-shipped"

runtime_version() {
  npx expo-updates runtimeversion:resolve --platform ios --workflow managed |
    node -e 'const v = JSON.parse(require("fs").readFileSync(0)).runtimeVersion; if (!v) process.exit(1); console.log(v)'
}

# record_shipped <runtime version> <commit>
record_shipped() {
  mkdir -p "$(dirname "$shipped_record")"
  printf 'runtime=%s\ncommit=%s\n' "$1" "$2" >"$shipped_record"
}

# shipped_value runtime|commit
shipped_value() {
  if [ -f "$shipped_record" ]; then sed -n "s/^$1=//p" "$shipped_record"; fi
}
