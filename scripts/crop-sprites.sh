#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
symbols=(H He C N O F Na Mg Al Si P S Cl K Ca Fe Cu Zn Br Ag I Ba Pt Au Pb)
columns=(44 128 212 296 380)
rows=(56 140 220 304 384)
mkdir -p public/assets/sprites
for i in "${!symbols[@]}"; do
  symbol=${symbols[i]}
  options=()
  if [[ $symbol == Ca ]]; then
    # Restore the missing zero in the atomic number in the atlas.
    options=(-fill '#656565' -draw 'rectangle 18,8 29,11 rectangle 18,20 29,23 rectangle 18,12 21,19 rectangle 26,12 29,19')
  fi
  convert assets/2.jpg -crop "76x76+${columns[i % 5]}+${rows[i / 5]}" +repage "${options[@]}" "public/assets/sprites/$symbol.png"
done
