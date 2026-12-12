#!/usr/bin/env bash
# Download the NCERT chapter PDFs listed in books.tsv into data/raw/ncert_pdfs/<code>/.
# Usage: scripts/local/download.sh [extra-ca-bundle.pem]
# ncert.nic.in is served under Let's Encrypt's Gen-Y chain (YE1 <- Root YE). Hosts whose
# trust store lacks Root YE can pass a bundle that adds root-ye-by-x2.pem (cross-signed by
# ISRG Root X2) from https://github.com/letsencrypt/website/tree/main/static/certs/gen-y.
# Books download in parallel (PARALLEL, default 3). A file is kept only if curl exits 0 and
# the file starts with %PDF and ends with %%EOF.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
export ROOT CA="${1:-}"
export UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"

fetch_book() {
  local code="$1" expected="$2"
  local dest="$ROOT/data/raw/ncert_pdfs/$code" ca_args=()
  [ -n "$CA" ] && ca_args=(--cacert "$CA")
  mkdir -p "$dest"
  for ch in $(seq 1 $((expected + 3))); do
    local f; f="$code$(printf '%02d' "$ch").pdf"
    [ -s "$dest/$f" ] && continue
    local ok=0 http=""
    for attempt in 1 2 3 4 5; do
      http=$(curl -sS -m 300 --retry 3 --retry-all-errors --retry-delay 3 "${ca_args[@]}" -A "$UA" \
        -o "$dest/$f.part" -w '%{http_code}' "https://ncert.nic.in/textbook/pdf/$f" 2>/dev/null); rc=$?
      if [ "$http" = "404" ]; then break; fi
      if [ $rc -eq 0 ] && [ "$http" = "200" ] && head -c 4 "$dest/$f.part" | grep -q '%PDF' \
         && tail -c 1100 "$dest/$f.part" | grep -q '%%EOF'; then ok=1; break; fi
      sleep $((attempt * 3))
    done
    if [ $ok -eq 1 ]; then mv "$dest/$f.part" "$dest/$f"
    else
      rm -f "$dest/$f.part"
      [ "$ch" -le "$expected" ] && echo "MISSING $f (HTTP $http)"
      [ "$ch" -gt "$expected" ] && break
    fi
  done
  echo "$code: $(ls "$dest"/*.pdf 2>/dev/null | wc -l) PDFs"
}
export -f fetch_book

tail -n +2 "$ROOT/scripts/local/books.tsv" | cut -f1,4 | \
  xargs -P "${PARALLEL:-3}" -L 1 bash -c 'fetch_book "$0" "$1"'
