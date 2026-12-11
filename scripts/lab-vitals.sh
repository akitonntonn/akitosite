#!/bin/sh
# 手元のブラウザでLighthouse（モバイル想定のラボ測定）を実行し、主要指標を表示する。
# PageSpeed Insights APIの利用制限を受けない。実利用者のデータ（CrUX）ではない点に注意。
# 使い方: scripts/lab-vitals.sh https://akitosite.com/ https://akitosite.com/games/
# Chrome以外を使う場合は CHROME_PATH を指定する（例: Brave）。
set -eu
[ "$#" -gt 0 ] || { echo "URLを1つ以上指定してください" >&2; exit 2; }
out=$(mktemp -d)
for url in "$@"; do
  file="$out/$(printf '%s' "$url" | tr -c 'A-Za-z0-9' '_').json"
  npx -y lighthouse@12 "$url" --quiet --only-categories=performance --form-factor=mobile \
    --chrome-flags="--headless=new --no-first-run --disable-extensions" \
    --output=json --output-path="$file" >/dev/null 2>&1 || { echo "失敗: $url" >&2; continue; }
  node -e '
    const r = require(process.argv[1]); const a = r.audits;
    console.log([process.argv[2], "score " + Math.round(r.categories.performance.score * 100),
      "LCP " + a["largest-contentful-paint"].displayValue, "CLS " + a["cumulative-layout-shift"].displayValue,
      "TBT " + a["total-blocking-time"].displayValue].join("  "));' "$file" "$url"
done
rm -rf "$out"
