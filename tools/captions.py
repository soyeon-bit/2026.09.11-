"""단어 타임스탬프(words) 공용 함수: 불러오기, 자막 줄 나누기, SRT 쓰기.

words 형식(모든 도구 공통): [{"word": "안녕하세요", "start": 0.12, "end": 0.58}, ...]
"""
import json
import re
from pathlib import Path

PUNCT_END = re.compile(r"[.!?。…~]$")
PUNCT_SOFT = re.compile(r"[,，、]$")


def load_words(path):
    """whisperX / faster-whisper / hyperframes transcript / 우리 words.json 어느 것이든 읽는다."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if isinstance(data, dict):
        if "word_segments" in data:
            data = data["word_segments"]
        elif "segments" in data:
            data = [w for s in data["segments"] for w in s.get("words", [])]
        elif "words" in data:
            data = data["words"]
    out = []
    for w in data:
        text = (w.get("word") or w.get("text") or "").strip()
        if not text or w.get("start") is None or w.get("end") is None:
            continue
        out.append({"word": text, "start": round(float(w["start"]), 3), "end": round(float(w["end"]), 3)})
    return out


def save_words(words, path):
    Path(path).write_text(json.dumps(words, ensure_ascii=False, indent=1), encoding="utf-8")


def chunk(words, max_chars=14, max_gap=0.35, max_dur=2.8):
    """화면 자막 한 덩어리씩 나눈다. 글자 수, 숨 쉬는 틈, 문장 끝, 최대 길이 기준."""
    chunks, cur = [], []
    for i, w in enumerate(words):
        if cur:
            text_len = len(" ".join(x["word"] for x in cur + [w]))
            gap = w["start"] - cur[-1]["end"]
            if text_len > max_chars or gap > max_gap or w["end"] - cur[0]["start"] > max_dur:
                chunks.append(cur)
                cur = []
        cur.append(w)
        if PUNCT_END.search(w["word"]) or (PUNCT_SOFT.search(w["word"]) and len(cur) >= 2):
            chunks.append(cur)
            cur = []
    if cur:
        chunks.append(cur)
    return chunks


def _ts(t):
    ms = int(round(max(t, 0) * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


def write_srt(words, path, max_chars=14, strip_punct=True):
    lines = []
    chunks = chunk(words, max_chars=max_chars)
    for i, c in enumerate(chunks, 1):
        text = " ".join(x["word"] for x in c)
        if strip_punct:
            text = re.sub(r"[.,，、]+(?=\s|$)", "", text)
        end = c[-1]["end"]
        if i < len(chunks):  # 다음 자막과 겹치지 않게, 짧은 틈은 메워서 깜빡임 방지
            nxt = chunks[i][0]["start"]
            end = nxt if nxt - end < 0.25 else end
        lines.append(f"{i}\n{_ts(c[0]['start'])} --> {_ts(end)}\n{text}\n")
    Path(path).write_text("\n".join(lines), encoding="utf-8")
    return len(chunks)
