#!/bin/bash
# Builds the now-playing helper: ./build.sh <output folder>. Same result as upstream's CMakeLists.txt, for arm64 only.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "${1:?usage: build.sh <output folder>}"
out="$(cd "$1" && pwd)"
fw="$out/MediaRemoteAdapter.framework"
flags=(-arch arm64 -mmacosx-version-min=14.0 -O2 -w -fobjc-arc -fvisibility=default "-I$here/include" "-I$here/src")

rm -rf "$fw"
mkdir -p "$fw/Versions/A/Resources"
xcrun clang "${flags[@]}" -dynamiclib -install_name @rpath/MediaRemoteAdapter.framework/Versions/A/MediaRemoteAdapter \
  "$here"/src/adapter/*.m "$here"/src/private/*.m "$here"/src/utility/*.m \
  -framework Foundation -framework AppKit -framework ImageIO -framework UniformTypeIdentifiers \
  -o "$fw/Versions/A/MediaRemoteAdapter"
cat > "$fw/Versions/A/Resources/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>MediaRemoteAdapter</string>
<key>CFBundleIdentifier</key><string>com.vandenbe.MediaRemoteAdapter</string>
<key>CFBundleName</key><string>MediaRemoteAdapter</string>
<key>CFBundlePackageType</key><string>FMWK</string>
<key>CFBundleShortVersionString</key><string>0.1</string>
<key>CFBundleVersion</key><string>0.1.0</string>
</dict></plist>
PLIST
ln -s A "$fw/Versions/Current"
ln -s Versions/Current/MediaRemoteAdapter "$fw/MediaRemoteAdapter"
ln -s Versions/Current/Resources "$fw/Resources"

xcrun clang "${flags[@]}" "$here"/src/test/*.m -framework Foundation -framework MediaPlayer -o "$out/MediaRemoteAdapterTestClient"
cp "$here/bin/mediaremote-adapter.pl" "$here/LICENSE" "$out/"
codesign --force --sign - "$fw"
codesign --force --sign - "$out/MediaRemoteAdapterTestClient"
