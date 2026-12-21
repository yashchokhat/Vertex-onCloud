#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
app="bin/Vertex Persistence Test.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
sed 's/dev.vertex.oncloud/dev.vertex.oncloud.smoke/g;s/Vertex onCloud/Vertex Persistence Test/g' macos/Info.plist > "$app/Contents/Info.plist"
cp macos/Vertex.icns "$app/Contents/Resources/"
cat > "$app/Contents/Resources/index.html" <<'HTML'
<!doctype html><meta charset="utf-8"><style>body{background:#081420;color:white;padding:50px;font:18px system-ui}button{background:cyan;padding:12px;border:none;border-radius:8px}pre{white-space:pre-wrap;line-height:1.4}</style>
<h1>Isolated provider tests</h1>
<p>Pull missing pinned Floci images and test temporary provider containers on private ports. Verify persistence across restart and remove test resources only.</p>
<button onclick="this.disabled=true;webkit.messageHandlers.vertex.postMessage(JSON.stringify({Method:'smoke'}))">Test all three providers</button>
<pre></pre>
HTML
go build -tags flocismoke -o "$app/Contents/MacOS/vertex-oncloud" ./macos
codesign --force --sign - --timestamp=none "$app"
