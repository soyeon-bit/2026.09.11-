#!/usr/bin/env python3
"""FFmpeg로 무음 구간과 군더더기 말("음", "어")을 찾아 자동 컷 편집 계획을 만든다.

사용법:
  python3 tools/autocut.py 영상.mp4 [--words analysis/영상/words.json]
결과(analysis/<이름>/):
  edit_plan.csv     → tools/render.py 에 그대로 넣는 컷 목록 (사람/AI가 고쳐도 됨)
  words_edited.json → 컷 후 영상 기준 단어 시간 (자막·모션용)
  subtitles.srt     → 컷 후 영상 기준 자막

옵션: --silence-db -35 (낮을수록 작은 소리도 말로 봄), --min-silence 0.35, --pad 0.08,
      --punch 1.12 (문장마다 번갈아 펀치인 줌, 1.0이면 끔), --keep-fillers
"""
import argparse
import csv
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from captions import load_words, save_words, write_srt  # noqa: E402

FILLERS = {"음", "어", "아", "그", "저", "뭐", "음..", "어..", "um", "uh", "er", "ah", "hmm", "음음", "어어"}


def media_duration(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                       capture_output=True, text=True)
    return float(r.stdout.strip())


def detect_silence(path, db, min_sil):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-af",
                        f"silencedetect=noise={db}dB:d={min_sil}", "-vn", "-f", "null", "-"],
                       capture_output=True, text=True)
    starts = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", r.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", r.stderr)]
    if len(ends) < len(starts):
        ends.append(media_duration(path))
    return [(max(s, 0.0), e) for s, e in zip(starts, ends)]


def subtract(keep, holes):
    """keep 구간들에서 holes 구간을 빼낸다."""
    out = []
    for ks, ke in keep:
        cur = [(ks, ke)]
        for hs, he in holes:
            nxt = []
            for s, e in cur:
                if he <= s or hs >= e:
                    nxt.append((s, e))
                else:
                    if hs > s:
                        nxt.append((s, hs))
                    if he < e:
                        nxt.append((he, e))
            cur = nxt
        out += cur
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("video")
    ap.add_argument("--words")
    ap.add_argument("--silence-db", type=float, default=-35)
    ap.add_argument("--min-silence", type=float, default=0.35)
    ap.add_argument("--pad", type=float, default=0.08, help="말 앞뒤로 남길 여유(초)")
    ap.add_argument("--punch", type=float, default=1.12)
    ap.add_argument("--keep-fillers", action="store_true")
    ap.add_argument("--max-chars", type=int, default=14)
    ap.add_argument("--out")
    a = ap.parse_args()

    name = Path(a.video).stem
    out = Path(a.out or Path("analysis") / name)
    out.mkdir(parents=True, exist_ok=True)
    dur = media_duration(a.video)

    holes = [(s + a.pad, e - a.pad) for s, e in detect_silence(a.video, a.silence_db, a.min_silence)
             if e - s > 2 * a.pad]
    words = load_words(a.words) if a.words else []
    fillers = []
    if words and not a.keep_fillers:
        for w in words:
            bare = re.sub(r"[.,!?~…]", "", w["word"]).lower()
            if bare in FILLERS:
                fillers.append(w)
        holes += [(w["start"], w["end"]) for w in fillers]
    holes.sort()

    keep = [(round(s, 3), round(e, 3)) for s, e in subtract([(0.0, dur)], holes) if e - s >= 0.12]
    if not keep:
        sys.exit("남길 구간이 없습니다. --silence-db 값을 더 낮춰 보세요 (예: -45)")

    # 문장(=컷 묶음) 시작마다 줌 1.0 ↔ punch 번갈아 → 점프컷이 자연스러워 보임
    rows, zoom_on = [], False
    for i, (s, e) in enumerate(keep):
        if i == 0 or s - keep[i - 1][1] > 0.6:
            zoom_on = not zoom_on if i else False
        rows.append({"start": f"{s:.3f}", "end": f"{e:.3f}",
                     "zoom": f"{a.punch if zoom_on else 1.0:.2f}", "note": ""})
    with open(out / "edit_plan.csv", "w", newline="", encoding="utf-8") as f:
        wr = csv.DictWriter(f, fieldnames=["start", "end", "zoom", "note"])
        wr.writeheader()
        wr.writerows(rows)

    kept_total = sum(e - s for s, e in keep)
    msg = [f"원본 {dur:.1f}s → 편집 후 {kept_total:.1f}s ({(1 - kept_total / dur) * 100:.0f}% 단축), 컷 {len(keep)}개",
           f"  {out / 'edit_plan.csv'}"]

    if words:
        filler_ids = {id(w) for w in fillers}
        edited, offset_map, acc = [], [], 0.0
        for s, e in keep:
            offset_map.append((s, e, acc))
            acc += e - s
        for w in words:
            if id(w) in filler_ids:
                continue
            mid = (w["start"] + w["end"]) / 2
            for s, e, base in offset_map:
                if s <= mid <= e:
                    ns = base + max(w["start"], s) - s
                    ne = base + min(w["end"], e) - s
                    edited.append({"word": w["word"], "start": round(ns, 3), "end": round(max(ne, ns + 0.05), 3)})
                    break
        save_words(edited, out / "words_edited.json")
        n = write_srt(edited, out / "subtitles.srt", max_chars=a.max_chars)
        msg += [f"  군더더기 말 {len(fillers)}개 제거, 자막 {n}줄",
                f"  {out / 'words_edited.json'}", f"  {out / 'subtitles.srt'}"]
    print("\n".join(msg))


if __name__ == "__main__":
    main()
