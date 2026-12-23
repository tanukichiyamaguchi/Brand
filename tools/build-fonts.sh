#!/usr/bin/env bash
# このサイトの書体を、使う字だけに絞った woff2 にして assets/fonts に置く。
#   ・見出しの明朝体       Shippori Mincho B1（600・800。SIL OFL）
#   ・英字と数字の書体     Bodoni Moda（立体・斜体。太さ 500〜800 を1つのファイルで持つ。SIL OFL）
# 本文の書体は、端末に入っているゴシック体を使う（css/lp.css の --f-sans）。ファイルは作らない。
#
# 軽さのため（2026年12月のオーナーの指示「サイトを軽量化」）、外のサイト（Google Fonts）からは読み込まず、
# 明朝体は「いま明朝体で表示している字 ＋ ひらがな ＋ 数字 ＋ 記号」だけを入れる。
# 文言に新しい字を足した時は必ず再実行すること（入っていない字は、端末の別の書体で表示される。node tools/check-fonts.js が見つける）。
#
# 必要なもの: curl、Node.js と Playwright（使っている字を集める tools/check-fonts.js のため）、
#             Python 3 と fonttools・brotli（pip install fonttools brotli）
# 使い方    : リポジトリのルートで  bash tools/build-fonts.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/assets/fonts"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
WEIGHTS="600 800"
NAMES="0,1,2,3,4,5,6,13,14"   # 著作権とライセンス（OFL）の表記を、ファイルの中に残す
mkdir -p "$OUT"

# 1. いま明朝体で表示している字を、太さごとに集める（$WORK/600.txt・800.txt）
node "$ROOT/tools/check-fonts.js" --list "$WORK"

# 2. ひらがな・数字・よく使う記号を足す（文言を少し直しただけで作り直しにならないように）
python3 - "$WORK" $WEIGHTS <<'PY'
import sys, pathlib
work = pathlib.Path(sys.argv[1])
extra = {chr(c) for lo, hi in ((0x30, 0x39), (0x3041, 0x3096)) for c in range(lo, hi + 1)}
extra |= set(' 、。・「」『』（）【】〜…ー※×％＋／＼！？：“”¥%+-.,★')
for w in sys.argv[2:]:
    f = work / (w + '.txt')
    chars = sorted(set(f.read_text(encoding='utf-8')) | extra)
    f.write_text(''.join(c for c in chars if c >= ' '), encoding='utf-8')
    print(w, len(chars), 'characters')
PY

# 3. 明朝体: 元のフォント（単一の TTF）を Google Fonts から取得し、太さごとに絞る。
#    古いブラウザを名乗ると、分割されていない TTF の URL が返る
curl -sS --fail --max-time 30 -H 'User-Agent: Mozilla/4.0' \
  "https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@${WEIGHTS// /;}&display=swap" -o "$WORK/mincho.css"
for w in $WEIGHTS; do
  url="$(grep -A6 "font-weight: $w" "$WORK/mincho.css" | grep -oE 'https://[^)]+' | head -1)"
  curl -sS --fail --max-time 180 -o "$WORK/src-$w.ttf" "$url"
  pyftsubset "$WORK/src-$w.ttf" --text-file="$WORK/$w.txt" --flavor=woff2 --no-hinting \
    --layout-features='kern,liga,ccmp,locl,mark,mkmk' --name-IDs="$NAMES" \
    --output-file="$OUT/shippori-mincho-b1-$w-subset.woff2"
done

# 4. 英字と数字: 使う字（英数字と記号・¥・×・∞）だけのファイルを Google Fonts から取得し、
#    太さを 500〜800 に絞る。文字の大きさに合わせた字形（opsz）は 11（細い線がいちばん太い、小さい字用の形）に固定する
#    （価格の「4」「¥」などの細い線がはっきり読める。ファイルも小さくなる）
UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
UNICODES='U+0020-007E,U+00A5,U+00D7,U+221E'
TEXT="$(python3 -c "import urllib.parse; print(urllib.parse.quote(''.join(map(chr, range(0x20, 0x7F))) + '¥×∞', safe=''))")"
for style in 0:bodoni-moda-subset 1:bodoni-moda-italic-subset; do
  ital="${style%%:*}"; name="${style#*:}"
  curl -sS --fail --max-time 30 -H "User-Agent: $UA" \
    "https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,opsz,wght@$ital,6..96,500..800&text=$TEXT&display=swap" -o "$WORK/en.css"
  curl -sS --fail --max-time 60 -o "$WORK/en-$ital.woff2" "$(grep -oE 'https://[^)]+' "$WORK/en.css" | head -1)"
  fonttools varLib.instancer -q "$WORK/en-$ital.woff2" wght=500:800 opsz=11 -o "$WORK/en-$ital.ttf"
  pyftsubset "$WORK/en-$ital.ttf" --unicodes="$UNICODES" --flavor=woff2 --no-hinting \
    --layout-features='kern' --name-IDs="$NAMES" --output-file="$OUT/$name.woff2"
done

ls -l "$OUT"
