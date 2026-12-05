#!/usr/bin/env bash
# 원본 영상 하나로 한 번에: 받아쓰기 → 자동 컷 → 컷 편집 렌더 → 자막·모션그래픽 얹기
# 사용법: bash tools/pipeline.sh my_videos/영상.mp4 [대본.txt] [강조색 FFE14D]
set -e
cd "$(dirname "$0")/.."
VIDEO="$1"; SCRIPT="$2"; ACCENT="${3:-FFE14D}"
[ -f "$VIDEO" ] || { echo "사용법: bash tools/pipeline.sh 영상.mp4 [대본.txt] [강조색]"; exit 1; }
NAME="$(basename "${VIDEO%.*}")"
A="analysis/$NAME"

echo "▶ 1/4 whisperX 받아쓰기 (단어 단위 시간)"
if [ -n "$SCRIPT" ]; then python3 tools/transcribe.py "$VIDEO" --script "$SCRIPT"
else python3 tools/transcribe.py "$VIDEO"; fi

echo "▶ 2/4 FFmpeg 자동 컷 계획 (무음·군더더기 말 제거)"
python3 tools/autocut.py "$VIDEO" --words "$A/words.json"

echo "▶ 3/4 FFmpeg 컷 편집 렌더"
python3 tools/render.py "$VIDEO" "$A/edit_plan.csv" --out "output/${NAME}_cut.mp4"

if [ -n "$SCRIPT" ]; then
  echo "▶ 4/4 HyperFrames 자막 + 모션그래픽 (대본 기준)"
  python3 tools/motion.py "$SCRIPT" --video "output/${NAME}_cut.mp4" --words "$A/words_edited.json" \
    --accent "$ACCENT" --name "$NAME" --render
  echo "완성: output/${NAME}_motion.mp4"
else
  echo "▶ 4/4 FFmpeg 자막 입히기 (대본이 없어서 받아쓰기 자막 사용)"
  python3 tools/render.py "$VIDEO" "$A/edit_plan.csv" --srt "$A/subtitles.srt" --color "$ACCENT" \
    --out "output/${NAME}_final.mp4"
  echo "완성: output/${NAME}_final.mp4"
fi
echo "※ 컷이 마음에 안 들면 $A/edit_plan.csv 를 고치고 3단계부터 다시 실행하세요."
