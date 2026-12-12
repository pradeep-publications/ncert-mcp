#!/usr/bin/env bash
# OCR a chapter whose PDF text layer is broken (e.g. keph107 Gravitation) into
# data/raw/ocr/<id>.txt; extract.ts prefers that file over the PDF text.
# Usage: scripts/local/ocr.sh keph107      (needs poppler-utils and tesseract-ocr)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
id="$1"; pdf="$ROOT/data/raw/ncert_pdfs/${id:0:5}/$id.pdf"
tmp="$(mktemp -d)"; mkdir -p "$ROOT/data/raw/ocr"
pdftoppm -r 300 -gray -png "$pdf" "$tmp/p"
: > "$ROOT/data/raw/ocr/$id.txt"
for img in "$tmp"/p-*.png; do
  OMP_THREAD_LIMIT=1 tesseract "$img" - --psm 3 -l eng 2>/dev/null >> "$ROOT/data/raw/ocr/$id.txt"
  printf '\n\n' >> "$ROOT/data/raw/ocr/$id.txt"
done
rm -rf "$tmp"
echo "$id: $(wc -c < "$ROOT/data/raw/ocr/$id.txt") chars"
