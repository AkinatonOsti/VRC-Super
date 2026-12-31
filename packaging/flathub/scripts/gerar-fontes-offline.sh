#!/usr/bin/env bash
# Gera cargo-sources.json e node-sources.json para o build offline do Flathub.
# Rode a partir da raiz do repositório VRC-Super, com internet.
# Requer: python3, pipx (ou pip), git.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
OUT="packaging/flathub"
TOOLS="$(mktemp -d)"
trap 'rm -rf "$TOOLS"' EXIT

if [ ! -f src-tauri/Cargo.lock ]; then
  echo "ERRO: src-tauri/Cargo.lock não existe. Gere e commite ele primeiro:" >&2
  echo "  cd src-tauri && cargo generate-lockfile && cd .." >&2
  echo "  git add src-tauri/Cargo.lock" >&2
  exit 1
fi

echo "==> Baixando flatpak-builder-tools"
git clone --depth 1 https://github.com/flatpak/flatpak-builder-tools.git "$TOOLS/tools"

echo "==> Gerando cargo-sources.json a partir de src-tauri/Cargo.lock"
python3 "$TOOLS/tools/cargo/flatpak-cargo-generator.py" \
  -o "$OUT/cargo-sources.json" src-tauri/Cargo.lock

echo "==> Instalando flatpak-node-generator"
pipx install "$TOOLS/tools/node/flatpak_node_generator" 2>/dev/null \
  || pip install --user "$TOOLS/tools/node/flatpak_node_generator"

echo "==> Gerando node-sources.json a partir de package-lock.json"
flatpak-node-generator --no-requests-cache \
  -o "$OUT/node-sources.json" npm package-lock.json

echo "Pronto: $OUT/cargo-sources.json e $OUT/node-sources.json"
echo "Confira se o node-sources inclui os binários linux x64/arm64"
echo "(@tauri-apps/cli, esbuild, rollup) antes de submeter."
