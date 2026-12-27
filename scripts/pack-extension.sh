#!/usr/bin/env bash
# 拡張機能を zip にする。
# 使用方法: npm run pack-extension -- <出力先.zip>
set -euo pipefail

if [ $# -ne 1 ]; then
  echo "使用方法: npm run pack-extension -- <出力先.zip>" >&2
  exit 2
fi

root="$(cd "$(dirname "$0")/.." && pwd)"
out="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
name=watching-anime-extension
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

cp -R "$root/extension" "$work/$name"
rm "$work/$name"/*.test.js
# 前の zip があると、zip は消したファイルを残して足してしまう
rm -f "$out"
(cd "$work" && zip -qr "$out" "$name")
