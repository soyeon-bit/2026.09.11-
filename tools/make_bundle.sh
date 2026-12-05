#!/usr/bin/env bash
# GPT/Gemini/Claude 어디에나 올릴 수 있게 스킬팩 + 분석 리포트를 zip 하나로 묶는다.
set -e
cd "$(dirname "$0")/.."
out="output/editing_skillpack_$(date +%Y%m%d).zip"
mkdir -p output
rm -f "$out"
zip -qr "$out" skillpack -x '*.gitkeep'
if ls analysis/*/report.md >/dev/null 2>&1; then
  zip -q "$out" analysis/*/report.md analysis/*/contact_sheet.jpg
fi
echo "만듦: $out"
