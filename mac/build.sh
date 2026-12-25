#!/bin/sh
# Build on an Apple silicon Mac with the Xcode command line tools.
set -eu
cd "$(dirname "$0")/.."
out="${1:-build}/Nietzsche.app"
mkdir -p "$out/Contents/MacOS" "$out/Contents/Resources"
cp mac/Info.plist "$out/Contents/"
cp mac/Nietzsche.icns "$out/Contents/Resources/"
python3 mac/bundle.py "$out/Contents/Resources/index.html"
xcrun clang -arch arm64 -mmacosx-version-min=13.0 -fobjc-arc -fblocks -O2 -framework Cocoa -framework WebKit mac/Browser.m -o "$out/Contents/MacOS/Nietzsche"
codesign --force --sign - "$out"
codesign --verify --strict --verbose "$out"
