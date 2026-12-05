#!/usr/bin/env python3
"""레퍼런스 영상 편집 스킬 분석기.

사용법: python3 tools/analyze.py references/영상.mp4 [--threshold 0.3]
결과: analysis/<영상이름>/ 에 report.json, report.md, 컷 지점 썸네일, 콘택트 시트
"""
import argparse, json, re, statistics, subprocess, sys
from pathlib import Path

def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)

def probe(path):
    out = run(["ffprobe", "-v", "error", "-print_format", "json",
               "-show_format", "-show_streams", str(path)]).stdout
    data = json.loads(out)
    v = next((s for s in data["streams"] if s["codec_type"] == "video"), {})
    a = next((s for s in data["streams"] if s["codec_type"] == "audio"), None)
    num, den = (v.get("r_frame_rate", "0/1").split("/") + ["1"])[:2]
    return {
        "duration": float(data["format"].get("duration", 0)),
        "width": v.get("width"), "height": v.get("height"),
        "fps": round(float(num) / float(den or 1), 2) if float(den or 1) else None,
        "has_audio": a is not None,
    }

def scene_cuts(path, threshold):
    r = run(["ffmpeg", "-hide_banner", "-i", str(path), "-vf",
             f"select='gt(scene,{threshold})',showinfo", "-an", "-f", "null", "-"])
    return [float(t) for t in re.findall(r"pts_time:([\d.]+)", r.stderr)]

def loudness(path):
    r = run(["ffmpeg", "-hide_banner", "-i", str(path), "-af", "ebur128", "-vn", "-f", "null", "-"])
    m_i = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)
    m_lra = re.findall(r"LRA:\s+(-?[\d.]+) LU", r.stderr)
    return {"integrated_lufs": float(m_i[-1]) if m_i else None,
            "loudness_range_lu": float(m_lra[-1]) if m_lra else None}

def silences(path):
    r = run(["ffmpeg", "-hide_banner", "-i", str(path), "-af",
             "silencedetect=noise=-35dB:d=0.4", "-vn", "-f", "null", "-"])
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", r.stderr)]
    durs = [float(x) for x in re.findall(r"silence_duration: ([\d.]+)", r.stderr)]
    return {"count": len(starts), "total_sec": round(sum(durs), 2)}

def color(path):
    r = run(["ffmpeg", "-hide_banner", "-i", str(path), "-vf",
             "fps=1,signalstats,metadata=print", "-an", "-f", "null", "-"])
    def avg(key):
        vals = [float(x) for x in re.findall(rf"lavfi.signalstats.{key}=([\d.]+)", r.stderr)]
        return round(statistics.mean(vals), 1) if vals else None
    return {"brightness_yavg_0_255": avg("YAVG"), "saturation_avg": avg("SATAVG"),
            "contrast_yrange": (lambda lo, hi: round(hi - lo, 1) if lo is not None and hi is not None else None)(avg("YLOW"), avg("YHIGH"))}

def thumbnails(path, times, outdir, duration):
    outdir.mkdir(parents=True, exist_ok=True)
    picks = times[:60] if times else [duration * i / 12 for i in range(12)]
    for i, t in enumerate(picks):
        run(["ffmpeg", "-y", "-v", "error", "-ss", f"{t + 0.1:.2f}", "-i", str(path),
             "-frames:v", "1", "-vf", "scale=360:-2", str(outdir / f"cut_{i:03d}_{t:07.2f}s.jpg")])
    # 콘택트 시트 (전체 흐름 한눈에)
    interval = max(duration / 24, 0.5)
    run(["ffmpeg", "-y", "-v", "error", "-i", str(path), "-vf",
         f"fps=1/{interval:.3f},scale=320:-2,tile=6x4", "-frames:v", "1",
         str(outdir.parent / "contact_sheet.jpg")])

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--threshold", type=float, default=0.3, help="컷 감지 민감도 (낮을수록 민감)")
    args = ap.parse_args()
    path = Path(args.video)
    out = Path("analysis") / path.stem
    out.mkdir(parents=True, exist_ok=True)

    info = probe(path)
    cuts = scene_cuts(path, args.threshold)
    bounds = [0.0] + cuts + [info["duration"]]
    shots = [round(b - a, 2) for a, b in zip(bounds, bounds[1:]) if b - a > 0.05]
    report = {
        "file": path.name, **info,
        "aspect": "세로(쇼츠/릴스)" if (info["height"] or 0) > (info["width"] or 0) else "가로",
        "cuts": {"count": len(cuts),
                 "per_minute": round(len(cuts) / (info["duration"] / 60), 1) if info["duration"] else 0,
                 "avg_shot_sec": round(statistics.mean(shots), 2) if shots else None,
                 "median_shot_sec": round(statistics.median(shots), 2) if shots else None,
                 "shortest_sec": min(shots) if shots else None,
                 "longest_sec": max(shots) if shots else None,
                 "first_3s_cuts": sum(1 for c in cuts if c < 3),
                 "times": [round(c, 2) for c in cuts]},
        "color": color(path),
        "audio": ({**loudness(path), "silences": silences(path)} if info["has_audio"] else None),
    }
    thumbnails(path, cuts, out / "frames", info["duration"])
    (out / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2))
    c = report["cuts"]
    md = f"""# {path.name} 분석
- 길이 {info['duration']:.1f}s · {info['width']}x{info['height']} ({report['aspect']}) · {info['fps']}fps
- 컷 {c['count']}개 · 분당 {c['per_minute']}컷 · 평균 샷 {c['avg_shot_sec']}s (중앙값 {c['median_shot_sec']}s)
- 첫 3초 컷 수(훅 속도): {c['first_3s_cuts']}
- 색: 밝기 {report['color']['brightness_yavg_0_255']} / 채도 {report['color']['saturation_avg']} / 대비 {report['color']['contrast_yrange']}
- 오디오: {report['audio']}

시각적 스킬(자막 스타일, 줌, 전환, B롤, 효과음)은 `frames/`와 `contact_sheet.jpg`를 Claude가 직접 보고 STYLE_SKILL.md에 정리합니다.
"""
    (out / "report.md").write_text(md)
    print(md)

if __name__ == "__main__":
    sys.exit(main())
