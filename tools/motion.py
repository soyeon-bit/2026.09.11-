#!/usr/bin/env python3
"""대본 → HyperFrames 자막 + 모션그래픽 영상.

사용법:
  python3 tools/motion.py 대본.txt                                  # 대본만으로 모션 영상 (배경색 위)
  python3 tools/motion.py 대본.txt --video 편집본.mp4 --words words.json   # 내 영상 위에 말소리에 딱 맞춰 얹기
  옵션: --accent FFE14D --bg 0E0E10 --text FFFFFF --font-file 내폰트.ttf --size portrait|landscape|square
        --render (바로 MP4로 렌더링) --name 프로젝트이름
결과: output/motion_<이름>/ (HyperFrames 프로젝트: index.html 수정 후 다시 렌더링 가능)

대본 쓰는 법 (한 줄 = 한 장면)
  # 제목 문장           → 큰 제목 카드
  ! 70% | 편집 시간 단축 → 큰 숫자 강조 (숫자 | 설명)
  - 항목                → 연달아 쓰면 목록 하나로 묶임
  그냥 문장             → 단어가 하나씩 튀어나오는 자막
  *강조단어*            → 강조색 + 크게
  [2.5] 문장            → 장면 길이 직접 지정(초)
"""
import argparse
import html
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).parent))
from captions import load_words  # noqa: E402

SIZES = {"portrait": (1080, 1920), "landscape": (1920, 1080), "square": (1080, 1080)}
CHARS_PER_SEC = 6.5  # 한국어 보통 말 빠르기(음절/초)
PRETENDARD = ROOT / "node_modules/pretendard/dist/web/static/woff2"
PRETENDARD_WEIGHTS = {700: "Bold", 800: "ExtraBold", 900: "Black"}


def parse_script(text):
    scenes = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        dur = None
        m = re.match(r"^\[(\d+(?:\.\d+)?)\]\s*(.*)$", line)
        if m:
            dur, line = float(m.group(1)), m.group(2)
        if line.startswith("#"):
            sc = {"type": "title", "text": line.lstrip("#").strip()}
        elif line.startswith("!"):
            num, _, label = line[1:].partition("|")
            sc = {"type": "number", "value": num.strip(), "text": label.strip()}
        elif line.startswith("- "):
            if scenes and scenes[-1]["type"] == "list" and scenes[-1].get("dur") is None:
                scenes[-1]["items"].append(line[2:].strip())
                continue
            sc = {"type": "list", "items": [line[2:].strip()]}
        else:
            sc = {"type": "caption", "text": line}
        sc["dur"] = dur
        scenes.append(sc)
    return scenes


def spoken(sc):
    if sc["type"] == "list":
        t = " ".join(sc["items"])
    elif sc["type"] == "number":
        t = f"{sc['value']} {sc['text']}"
    else:
        t = sc["text"]
    return re.sub(r"[*#!|]", "", t)


def bare_len(t):
    return len(re.sub(r"[^\w%]", "", t))


def assign_times(scenes, words, video_dur):
    """장면마다 시작/길이를 정한다. words가 있으면 실제 목소리 시간에 맞춘다."""
    if words:
        wi = 0
        for sc in scenes:
            need = bare_len(spoken(sc))
            got, first = 0, None
            while wi < len(words) and (got < need * 0.85 or first is None):
                first = words[wi] if first is None else first
                got += bare_len(words[wi]["word"])
                wi += 1
            if first is None:  # 말이 끝났는데 장면이 남음
                first = last = {"start": scenes[-1]["start"] + 1, "end": scenes[-1]["start"] + 2}
            else:
                last = words[wi - 1]
            sc["start"], sc["words"] = first["start"], [w for w in words if first["start"] <= w["start"] <= last["start"]]
        for i, sc in enumerate(scenes):
            nxt = scenes[i + 1]["start"] if i + 1 < len(scenes) else (video_dur or sc["words"][-1]["end"] + 0.6 if sc.get("words") else sc["start"] + 2)
            sc["duration"] = round(max(nxt - sc["start"], 0.6), 3)
    else:
        t = 0.0
        for sc in scenes:
            base = bare_len(spoken(sc)) / CHARS_PER_SEC + (0.8 if sc["type"] in ("title", "number", "list") else 0.5)
            sc["start"], sc["duration"] = round(t, 3), round(sc["dur"] or max(base, 1.4), 3)
            t += sc["duration"]
        if video_dur and t < video_dur:
            scenes[-1]["duration"] = round(video_dur - scenes[-1]["start"], 3)
    return scenes


def emph(text):
    """*강조* 표시를 읽어 [(글자, 강조여부, 뒤에_띄어쓰기)] 로 만든다. 단어 안 강조(*저장*하세요)도 붙여 쓴다."""
    out, em = [], False
    for word in text.split():
        parts = word.split("*")
        for k, part in enumerate(parts):
            if k:
                em = not em
            if part:
                out.append([html.escape(part), em, False])
        if out:
            out[-1][2] = True
    return [tuple(x) for x in out]


def spans_of(text):
    return "".join('<span class="%s">%s</span>%s' % ("em" if e else "w", t, " " if sp else "") for t, e, sp in emph(text))


def build(scenes, a, w, h, total, video_name, font_face):
    overlay = bool(video_name)
    body, js = [], []
    for i, sc in enumerate(scenes):
        sid, s, d = f"s{i}", sc["start"], sc["duration"]
        js.append(f'tl.to("#{sid}",{{opacity:0,duration:0.15}},{s + d - 0.15:.3f});')
        if sc["type"] == "title":
            body.append(f'<section id="{sid}" class="clip scene title" data-start="{s}" data-duration="{d}">'
                        f'<div class="panel"><h1>{spans_of(sc["text"])}</h1>'
                        f'<div class="bar"></div></div></section>')
            js += [f'tl.fromTo("#{sid} h1",{{opacity:0,scale:0.82,y:40}},{{opacity:1,scale:1,y:0,duration:0.45,ease:"back.out(1.7)"}},{s:.3f});',
                   f'tl.fromTo("#{sid} .bar",{{scaleX:0}},{{scaleX:1,duration:0.4,ease:"power3.out"}},{s + 0.25:.3f});']
        elif sc["type"] == "number":
            body.append(f'<section id="{sid}" class="clip scene number" data-start="{s}" data-duration="{d}">'
                        f'<div class="panel"><div class="big">{html.escape(sc["value"])}</div>'
                        f'<p>{html.escape(re.sub(r"[*]", "", sc["text"]))}</p></div></section>')
            js += [f'tl.fromTo("#{sid} .big",{{opacity:0,scale:0.3}},{{opacity:1,scale:1,duration:0.5,ease:"back.out(2.2)"}},{s:.3f});',
                   f'tl.fromTo("#{sid} p",{{opacity:0,y:30}},{{opacity:1,y:0,duration:0.35}},{s + 0.3:.3f});']
        elif sc["type"] == "list":
            items = "".join(f'<li><span class="dot"></span>{html.escape(re.sub(r"[*]", "", it))}</li>' for it in sc["items"])
            body.append(f'<section id="{sid}" class="clip scene list" data-start="{s}" data-duration="{d}">'
                        f'<div class="panel"><ul>{items}</ul></div></section>')
            step = min(0.5, max(d - 0.6, 0.3) / max(len(sc["items"]), 1))
            for k in range(len(sc["items"])):
                js.append(f'tl.fromTo("#{sid} li:nth-child({k + 1})",{{opacity:0,x:-80}},{{opacity:1,x:0,duration:0.35,ease:"power3.out"}},{s + k * step:.3f});')
        else:
            toks = emph(sc["text"])
            spans = spans_of(sc["text"])
            body.append(f'<section id="{sid}" class="clip scene caption" data-start="{s}" data-duration="{d}"><p>{spans}</p></section>')
            # 말소리 시간이 있으면 단어가 말해지는 순간 등장, 없으면 장면 앞 45%에 고르게
            times = []
            sw = sc.get("words") or []
            if sw and len(sw) >= len(toks):
                ratio = len(sw) / len(toks)
                times = [sw[int(k * ratio)]["start"] for k in range(len(toks))]
            else:
                times = [s + k * (d * 0.45 / max(len(toks), 1)) for k in range(len(toks))]
            for k, ((_, e, _sp), t) in enumerate(zip(toks, times)):
                sel = f'#{sid} p span:nth-child({k + 1})'
                if e:
                    js += [f'tl.fromTo("{sel}",{{opacity:0,scale:0.4}},{{opacity:1,scale:1.18,duration:0.22,ease:"back.out(3)"}},{t:.3f});',
                           f'tl.to("{sel}",{{scale:1,duration:0.2}},{t + 0.22:.3f});']
                else:
                    js.append(f'tl.fromTo("{sel}",{{opacity:0,y:24}},{{opacity:1,y:0,duration:0.18,ease:"power2.out"}},{t:.3f});')

    video_tag = (f'<video id="bg" class="clip" src="assets/{video_name}" data-start="0" data-duration="{total}" '
                 f'data-has-audio="true" playsinline></video>') if overlay else ""
    cap_pos = "align-items:flex-end;padding-bottom:22%;" if overlay else "align-items:center;"
    panel_bg = "background:rgba(0,0,0,.55);padding:48px 56px;border-radius:28px;" if overlay else ""
    shadow = "text-shadow:0 4px 0 #000,0 0 18px rgba(0,0,0,.7);" if overlay else ""
    cap_size = round(w * (0.075 if h > w else 0.045))
    css = f"""
{font_face}
:root{{--bg:#{a.bg};--ink:#{a.text};--accent:#{a.accent};--font:'UserFont',sans-serif;}}
*{{margin:0;padding:0;box-sizing:border-box}}
html,body{{width:{w}px;height:{h}px;overflow:hidden;background:var(--bg)}}
#root{{position:relative;width:100%;height:100%;font-family:var(--font);color:var(--ink)}}
#bg{{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}}
.clip{{position:absolute;inset:0}}
.scene{{display:flex;justify-content:center;padding:0 7%;text-align:center;align-items:center;opacity:1}}
.caption{{{cap_pos}}}
.caption p{{font-size:{cap_size}px;font-weight:800;line-height:1.3;letter-spacing:-0.02em;word-break:keep-all;{shadow}}}
.caption span{{display:inline-block}}
.em{{color:var(--accent);display:inline-block}}
.panel{{{panel_bg}}}
.title h1{{font-size:{round(cap_size * 1.35)}px;font-weight:900;line-height:1.2;letter-spacing:-0.03em;word-break:keep-all;{shadow}}}
.title h1 span{{display:inline-block}}
.bar{{height:14px;width:60%;margin:32px auto 0;background:var(--accent);border-radius:7px;transform-origin:left center}}
.number .big{{font-size:{round(cap_size * 3)}px;font-weight:900;color:var(--accent);line-height:1;{shadow}}}
.number p{{font-size:{round(cap_size * 0.8)}px;font-weight:700;margin-top:24px;{shadow}}}
.list ul{{list-style:none;text-align:left}}
.list li{{font-size:{round(cap_size * 0.85)}px;font-weight:800;margin:28px 0;display:flex;align-items:center;gap:28px;{shadow}}}
.dot{{width:{round(cap_size * 0.35)}px;height:{round(cap_size * 0.35)}px;border-radius:50%;background:var(--accent);flex:none}}
"""
    return f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width={w}, height={h}"/>
<script src="gsap.min.js"></script>
<style>{css}</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="{total}" data-width="{w}" data-height="{h}">
{video_tag}
{chr(10).join(body)}
</div>
<script>
const tl = gsap.timeline({{ paused: true }});
{chr(10).join(js)}
window.__timelines = window.__timelines || {{}};
window.__timelines["main"] = tl;
tl.seek(0);
</script>
</body>
</html>
"""


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                        "stream=width,height:format=duration", "-of", "json", str(path)], capture_output=True, text=True)
    d = json.loads(r.stdout)
    s = d["streams"][0]
    return s["width"], s["height"], float(d["format"]["duration"])


def find_gsap():
    for p in [ROOT / "node_modules/gsap/dist/gsap.min.js"]:
        if p.exists():
            return p
    sys.exit("gsap이 없습니다. 저장소 폴더에서 `npm install` 을 한 번 실행하세요.")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("script")
    ap.add_argument("--video")
    ap.add_argument("--words")
    ap.add_argument("--accent", default="FFE14D")
    ap.add_argument("--bg", default="0E0E10")
    ap.add_argument("--text", default="FFFFFF")
    ap.add_argument("--font-file", help="내 폰트 파일(.ttf/.otf/.woff2). 없으면 무료 폰트 Pretendard")
    ap.add_argument("--size", default="portrait", choices=SIZES)
    ap.add_argument("--name")
    ap.add_argument("--render", action="store_true")
    ap.add_argument("--quality", default="standard", help="draft(빠른 미리보기) / standard / high")
    a = ap.parse_args()

    scenes = parse_script(Path(a.script).read_text(encoding="utf-8"))
    if not scenes:
        sys.exit("대본이 비어 있습니다")
    words = load_words(a.words) if a.words else []
    if a.video:
        w, h, vdur = probe(a.video)
    else:
        (w, h), vdur = SIZES[a.size], 0
    scenes = assign_times(scenes, words, vdur)
    total = round(vdur or scenes[-1]["start"] + scenes[-1]["duration"], 3)

    name = a.name or Path(a.script).stem
    proj = ROOT / "output" / f"motion_{name}"
    (proj / "assets").mkdir(parents=True, exist_ok=True)
    shutil.copy(find_gsap(), proj / "gsap.min.js")
    vname = None
    if a.video:
        vname = "video" + Path(a.video).suffix
        shutil.copy(a.video, proj / "assets" / vname)
    # 폰트를 프로젝트에 넣어서 어느 컴퓨터에서 렌더링해도 같은 글씨체가 나오게 한다
    (proj / "assets" / "fonts").mkdir(exist_ok=True)
    faces = []
    if a.font_file:
        ff = Path(a.font_file)
        shutil.copy(ff, proj / "assets" / "fonts" / ff.name)
        faces.append(f"@font-face{{font-family:'UserFont';src:url('assets/fonts/{ff.name}');font-weight:100 900;}}")
    elif PRETENDARD.exists():
        for weight, label in PRETENDARD_WEIGHTS.items():
            fn = f"Pretendard-{label}.woff2"
            shutil.copy(PRETENDARD / fn, proj / "assets" / "fonts" / fn)
            faces.append(f"@font-face{{font-family:'UserFont';src:url('assets/fonts/{fn}') format('woff2');font-weight:{weight};}}")
    else:
        sys.exit("기본 폰트가 없습니다. 저장소 폴더에서 `npm install` 을 실행하거나 --font-file 을 주세요.")
    (proj / "index.html").write_text(build(scenes, a, w, h, total, vname, "\n".join(faces)), encoding="utf-8")
    (proj / "scenes.json").write_text(json.dumps(
        [{k: v for k, v in s.items() if k != "words"} for s in scenes], ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"장면 {len(scenes)}개, 총 {total:.1f}s → {proj}/index.html")

    if a.render:
        mp4 = ROOT / "output" / f"{name}_motion.mp4"
        cmd = [str(ROOT / "node_modules/.bin/hyperframes"), "render", "-q", a.quality, "-o", str(mp4)]
        print("렌더링 중... (HyperFrames)")
        r = subprocess.run(cmd, cwd=proj)
        if r.returncode:
            sys.exit("렌더링 실패: output 폴더에서 `npx hyperframes check`로 원인을 확인하세요")
        print(f"완료: {mp4}")
    else:
        print(f"미리보기: cd {proj} && npx hyperframes preview\n렌더링: python3 tools/motion.py {a.script} ... --render")


if __name__ == "__main__":
    main()
