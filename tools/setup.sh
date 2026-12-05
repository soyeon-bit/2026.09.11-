#!/usr/bin/env bash
# 처음 한 번만: 필요한 프로그램 설치 (Mac / Linux / Windows의 Git Bash·WSL)
set -e
cd "$(dirname "$0")/.."
echo "1) FFmpeg 확인"
if ! command -v ffmpeg >/dev/null; then
  echo "   FFmpeg가 없습니다. Mac: brew install ffmpeg / Windows: winget install ffmpeg / Ubuntu: sudo apt install ffmpeg"
  exit 1
fi
echo "2) HyperFrames + 폰트(Pretendard) + GSAP 설치 (Node.js 22 이상 필요)"
npm install
echo "3) whisperX 설치 (자막용, 처음엔 몇 분 걸림)"
python3 -m pip install --upgrade whisperx
echo "완료! 첫 실행 때 받아쓰기 모델(약 3GB)을 자동으로 내려받습니다."
