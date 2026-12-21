#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export PATH="$PWD/.tools/bin:$PWD/node_modules/.bin:$PATH"
export SDKROOT="$(xcrun --sdk macosx --show-sdk-path)"
export MACOSX_DEPLOYMENT_TARGET=13.0
export CGO_LDFLAGS="-mmacosx-version-min=13.0"
preview=false
out=bin
case ${1:-build} in
 preview) preview=true; out=bin/preview ;;
 build) ;;
 *) echo "Usage: $0 [preview|build]";exit 2;;
esac
app="$out/Vertex onCloud.app"
contents="$app/Contents"
res="$contents/Resources"
mkdir -p "$contents/MacOS" "$res"
cp macos/Info.plist "$contents/"
cp desktop/frontend/public/* "$res/"
cp macos/Vertex.icns "$res/"
esbuild macos/main.tsx --bundle --minify --platform=browser --target=safari15 --define:PREVIEW="$preview" --outfile="$res/main.js"
sed 's|<script type="module" src="/src/main.tsx"></script>|<link rel="stylesheet" href="main.css"><script defer src="main.js"></script>|' desktop/frontend/index.html > "$res/index.html"
go build -trimpath -ldflags="-s -w" -o "$contents/MacOS/vertex-oncloud" ./macos
plutil -lint "$contents/Info.plist"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --deep --strict "$app"
echo "$app"
