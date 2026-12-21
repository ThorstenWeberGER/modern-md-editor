#!/bin/sh
# Runs a command inside a fresh, unlocked Linux keyring (GNOME Keyring in a temp folder), so the key tests use real
# encrypted storage and never touch your own keyring. Needs: dbus-daemon, gnome-keyring, libsecret-tools.
# Example: sh tests/with_keyring.sh python tests/test_api_key.py
KR=$(mktemp -d)
trap 'rm -rf "$KR"' EXIT
XDG_DATA_HOME="$KR" dbus-run-session -- sh -c 'echo test | gnome-keyring-daemon --unlock --components=secrets >/dev/null 2>&1; "$@"' sh "$@" 2>&1 | grep -v "fd limit"
