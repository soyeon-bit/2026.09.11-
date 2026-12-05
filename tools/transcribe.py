#!/usr/bin/env python3
"""whisperX로 목소리를 단어 단위(0.01초)로 받아써서 정확한 자막을 만든다.

사용법:
  python3 tools/transcribe.py 영상.mp4                       # 받아쓰기 → words.json + .srt
  python3 tools/transcribe.py 영상.mp4 --script 대본.txt     # ★ 정확도 최고: 대본 글자를 목소리에 정렬
  python3 tools/transcribe.py --import 기존.json|.srt         # 다른 도구 결과를 우리 형식으로 변환

옵션: --model large-v3 (기본) / medium / small, --language ko, --max-chars 14, --device cpu|cuda
결과: analysis/<이름>/words.json, analysis/<이름>/<이름>.srt

정확도 올리는 요령
1. 대본이 있으면 --script: 받아쓰기 오타가 사라지고, 대본 글자 그대로 시간만 맞춘다.
2. 대본이 없으면 --hint "고유명사, 브랜드명": 자주 틀리는 단어를 미리 알려준다.
3. large-v3 모델 + 단어 정렬(wav2vec2) = 단어 시작/끝을 소리 기준으로 다시 맞춤.
"""
import argparse
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from captions import load_words, save_words, write_srt  # noqa: E402


def srt_to_words(path):
    """SRT를 단어 단위로 쪼갠다(블록 시간 안에서 글자 수 비례 배분)."""
    text = Path(path).read_text(encoding="utf-8-sig")
    words = []
    for block in re.split(r"\n\s*\n", text.strip()):
        m = re.search(r"(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)", block)
        if not m:
            continue
        g = [int(x) for x in m.groups()]
        s = g[0] * 3600 + g[1] * 60 + g[2] + g[3] / 1000
        e = g[4] * 3600 + g[5] * 60 + g[6] + g[7] / 1000
        body = " ".join(block[m.end():].split())
        toks = body.split()
        total = sum(len(t) for t in toks) or 1
        t = s
        for tok in toks:
            d = (e - s) * len(tok) / total
            words.append({"word": tok, "start": round(t, 3), "end": round(t + d, 3)})
            t += d
    return words


def duration(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                       capture_output=True, text=True)
    return float(r.stdout.strip() or 0)


def run_whisperx(media, a):
    try:
        import whisperx
    except ImportError:
        sys.exit("whisperX가 없습니다. 먼저 설치하세요: bash tools/setup.sh  (또는 pip install whisperx)")
    device = a.device
    if device == "auto":
        try:
            import torch
            device = "cuda" if torch.cuda.is_available() else "cpu"
        except ImportError:
            device = "cpu"
    compute = "float16" if device == "cuda" else "int8"
    audio = whisperx.load_audio(str(media))

    if a.script:
        script = Path(a.script).read_text(encoding="utf-8")
        script = re.sub(r"[#*!]|^-\s*", "", script, flags=re.M)  # motion 표시 기호 제거
        lines = [ln.strip() for ln in script.splitlines() if ln.strip()]
        dur = len(audio) / 16000
        if dur <= 240:
            # 대본 전체를 한 구간으로 두고 소리에 강제 정렬 → 대본 글자 그대로, 시간만 정확하게
            segments = [{"text": " ".join(lines), "start": 0.0, "end": dur}]
        else:
            # 긴 영상은 받아쓰기로 구간을 먼저 잡고, 대본을 힌트로 준다
            model = whisperx.load_model(a.model, device, compute_type=compute, language=a.language,
                                        asr_options={"initial_prompt": " ".join(lines)[:800]})
            segments = model.transcribe(audio, batch_size=8, language=a.language)["segments"]
            print("※ 4분 넘는 영상이라 대본은 힌트로만 썼습니다. 결과 자막을 대본과 비교해 확인하세요.")
    else:
        opts = {"initial_prompt": a.hint} if a.hint else {}
        model = whisperx.load_model(a.model, device, compute_type=compute, language=a.language, asr_options=opts)
        segments = model.transcribe(audio, batch_size=8, language=a.language)["segments"]

    align_model, meta = whisperx.load_align_model(language_code=a.language, device=device)
    result = whisperx.align(segments, align_model, meta, audio, device, return_char_alignments=False)
    words = []
    for w in result.get("word_segments", []):
        if w.get("start") is None:  # 숫자·기호 등 정렬 못 한 단어는 앞 단어 끝에 붙인다
            if words:
                words[-1]["word"] += " " + w["word"].strip()
            continue
        words.append({"word": w["word"].strip(), "start": round(w["start"], 3), "end": round(w["end"], 3)})
    return words


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("media", nargs="?")
    ap.add_argument("--script", help="대본 텍스트 파일 (있으면 정확도 최고)")
    ap.add_argument("--hint", help="자주 틀리는 고유명사 힌트 (예: '하이퍼프레임즈, 클로드')")
    ap.add_argument("--import", dest="imp", help="기존 SRT/JSON 변환만")
    ap.add_argument("--model", default="large-v3")
    ap.add_argument("--language", default="ko")
    ap.add_argument("--device", default="auto")
    ap.add_argument("--max-chars", type=int, default=14, help="자막 한 줄 최대 글자 수")
    ap.add_argument("--out", help="결과 폴더 (기본 analysis/<이름>)")
    a = ap.parse_args()

    src = a.imp or a.media
    if not src:
        ap.error("영상 파일 또는 --import 파일이 필요합니다")
    name = Path(src).stem
    out = Path(a.out or Path("analysis") / name)
    out.mkdir(parents=True, exist_ok=True)

    if a.imp:
        words = srt_to_words(a.imp) if a.imp.lower().endswith((".srt", ".vtt")) else load_words(a.imp)
    else:
        words = run_whisperx(a.media, a)

    save_words(words, out / "words.json")
    n = write_srt(words, out / f"{name}.srt", max_chars=a.max_chars)
    print(f"단어 {len(words)}개 → 자막 {n}줄\n  {out/'words.json'}\n  {out/(name + '.srt')}")


if __name__ == "__main__":
    main()
