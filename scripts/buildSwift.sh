#!/bin/sh
# node-gyp builds each architecture separately, including during prebuildify.
set -eu

output="$1"
case "$2" in
  arm64) arch=arm64 ;;
  x64) arch=x86_64 ;;
  *) echo "Unsupported StoreKit architecture: $2" >&2; exit 1 ;;
esac
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$output"
swiftc -parse-as-library -emit-library -static -O \
  -module-name StoreKitBridge -swift-version 5 \
  -target "$arch-apple-macos13.0" \
  "$root"/swift/*.swift \
  -o "$output/libStoreKitBridge.a"
