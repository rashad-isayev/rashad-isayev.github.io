#!/usr/bin/env bash
# Rebuilds vendor/three/three.bundle.min.js from the official npm package.
# The site itself has no build step: this script only refreshes the vendored
# library, which is committed so GitHub Pages can serve it as a static file.
#
# Usage: tools/build-vendor.sh [three-version]
set -euo pipefail
VERSION="${1:-0.187.0}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

cd "$WORK"
npm init -y >/dev/null
npm install --silent "three@$VERSION" esbuild@0.25
cat > entry.js <<JS
export * from 'three';
export { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
JS
npx esbuild entry.js --bundle --format=esm --minify --legal-comments=inline \
  --outfile="$ROOT/vendor/three/three.bundle.min.js"
cp node_modules/three/LICENSE "$ROOT/vendor/three/LICENSE"
echo "Bundled three@$VERSION"
