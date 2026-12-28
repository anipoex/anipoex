# Sourced by the apps' run scripts, which define `launch` and `stop`.

# Launches the app now, and again when a file under the given paths is saved.
on_save() {
  saved=$(mktemp)
  trap 'stop; rm -f "$saved"' EXIT
  trap exit INT TERM
  while :; do
    touch "$saved"
    echo "Building…"
    if launch; then echo "Open. Waiting for a save…"; else echo "Failed: fix it and save."; fi
    until [ -n "$(find "$@" -newer "$saved" -type f | head -1)" ]; do sleep 1; done
  done
}
