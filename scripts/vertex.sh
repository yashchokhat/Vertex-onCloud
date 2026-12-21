#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export PATH="$PWD/.tools/bin:$PATH"
if [ "$(uname)" = Darwin ]; then
 export SDKROOT="$(xcrun --sdk macosx --show-sdk-path)"
elif [ "$(uname)" = Linux ]; then
 . /etc/os-release
 echo "Checking $PRETTY_NAME"
 command -v cc >/dev/null
 pkg-config --exists gtk4 webkitgtk-6.0 || { echo "Install GTK4 and WebKitGTK 6.0 development packages (see README).";exit 1; }
fi
exec node scripts/tasks.mjs "$@"
