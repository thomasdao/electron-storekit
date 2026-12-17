#!/bin/sh
set -eu

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
addon=electron-storekit.node
out=prebuilds/darwin-x64+arm64

for arch in x64 arm64; do
  prebuildify native --out "$tmp" --name electron-storekit --napi --strip --arch "$arch"
done

xcrun lipo -create "$tmp/prebuilds/darwin-x64/$addon" "$tmp/prebuilds/darwin-arm64/$addon" -output "$tmp/$addon"
for arch in x86_64 arm64; do
  xcrun lipo "$tmp/$addon" -verify_arch "$arch"
done
mkdir -p "$out"
mv "$tmp/$addon" "$out/$addon"
