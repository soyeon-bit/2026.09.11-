#!/usr/bin/env python3
"""AI가 만든 edit_plan.csv(+ subtitles.srt)로 영상을 자동 편집한다. 어떤 AI가 만든 계획이든 형식만 맞으면 된다.

사용법: python3 tools/render.py 원본.mp4 edit_plan.csv [--srt subtitles.srt] [--out output/결과.mp4]
        [--font-size 16] [--color FFFFFF] [--font-file 내폰트.ttf] [--lufs -14]
CSV 열: start,end,zoom,note  (원본 기준 초, 남길 구간만)
"""
import argparse, csv, subprocess, sys
from pathlib import Path

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video"); ap.add_argument("plan")
    ap.add_argument("--srt"); ap.add_argument("--out")
    ap.add_argument("--font-size", type=int, default=16)
    ap.add_argument("--color", default="FFFFFF", help="자막 색 RRGGBB")
    ap.add_argument("--font-file", help="자막 폰트 파일 (없으면 Pretendard ExtraBold)")
    ap.add_argument("--lufs", type=float, default=-14)
    a = ap.parse_args()

    with open(a.plan, newline="", encoding="utf-8-sig") as f:
        rows = [r for r in csv.DictReader(f) if r.get("start", "").strip()]
    if not rows:
        sys.exit("edit_plan.csv에 구간이 없습니다")

    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                            "stream=width,height", "-of", "csv=p=0", a.video], capture_output=True, text=True)
    w, h = (int(x) for x in probe.stdout.strip().split(",")[:2])
    w, h = w - w % 2, h - h % 2

    parts, labels = [], []
    for i, r in enumerate(rows):
        s, e = float(r["start"]), float(r["end"])
        z = float(r.get("zoom") or 1.0)
        v = f"[0:v]trim={s}:{e},setpts=PTS-STARTPTS"
        if z != 1.0:
            v += f",scale=iw*{z}:ih*{z},crop={w}:{h}"
        v += f",scale={w}:{h},setsar=1[v{i}]"
        parts += [v, f"[0:a]atrim={s}:{e},asetpts=PTS-STARTPTS[a{i}]"]
        labels.append(f"[v{i}][a{i}]")
    parts.append("".join(labels) + f"concat=n={len(rows)}:v=1:a=1[vc][ac]")
    vout = "[vc]"
    if a.srt:
        srt = str(Path(a.srt).resolve()).replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
        bgr = a.color[4:6] + a.color[2:4] + a.color[0:2]
        root = Path(__file__).resolve().parent.parent
        ff = Path(a.font_file) if a.font_file else root / "node_modules/pretendard/dist/public/static/Pretendard-ExtraBold.otf"
        font_opt = ""
        if ff.exists():
            fdir = str(ff.resolve().parent).replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
            fname = "Pretendard ExtraBold" if not a.font_file else ff.stem.replace("-", " ")
            font_opt, fdir_opt = f"FontName={fname},", f":fontsdir='{fdir}'"
        else:
            fdir_opt = ""
        style = (f"{font_opt}FontSize={a.font_size},Bold=1,PrimaryColour=&H00{bgr},"
                 "OutlineColour=&H00000000,BorderStyle=1,Outline=2,Shadow=0,Alignment=2,MarginV=60")
        parts.append(f"[vc]subtitles='{srt}'{fdir_opt}:force_style='{style}'[vs]")
        vout = "[vs]"
    parts.append(f"[ac]loudnorm=I={a.lufs}:TP=-1.5:LRA=11[ao]")

    out = Path(a.out or Path("output") / (Path(a.video).stem + "_edited.mp4"))
    out.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-y", "-v", "error", "-i", a.video, "-filter_complex", ";".join(parts),
           "-map", vout, "-map", "[ao]", "-c:v", "libx264", "-crf", "18", "-preset", "medium",
           "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(out)]
    r = subprocess.run(cmd)
    if r.returncode:
        sys.exit("렌더링 실패")
    print(f"완료: {out}")
    notes = [f"{r['start']}~{r['end']}s: {r['note']}" for r in rows if r.get("note", "").strip()]
    if notes:
        print("직접 넣을 것(효과음/B롤 등):\n  " + "\n  ".join(notes))

if __name__ == "__main__":
    main()
