"""Tạo audio giọng Anh-Anh cho các bài học bằng Kokoro (chạy trên máy tính, miễn phí).

Cách chạy, từ thư mục solar-english-coach:
    ..\\_voice-tools\\venv\\Scripts\\python.exe scripts\\make_audio.py ..\\_voice-tools\\models

Câu nào không đổi thì được bỏ qua.
"""
import hashlib
import json
import sys
from pathlib import Path

import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
LESSONS = ROOT / "src" / "lessons"
OUT = ROOT / "public" / "audio"
CACHE = ROOT / "scripts" / "audio-cache.json"

JOHN, NAM, GUIDE = "bm_george", "bm_daniel", "bf_emma"
SPEED = 0.95


def collect():
    """Trả về danh sách (id, câu tiếng Anh, giọng đọc)."""
    say = lambda x: x.get("say", x["en"])
    clips = [(x["id"], say(x), GUIDE) for x in json.loads((LESSONS / "rescue.json").read_text("utf-8"))]
    for path in sorted(LESSONS.glob("day*.json")):
        lesson = json.loads(path.read_text("utf-8"))
        clips += [(x["id"], say(x), GUIDE) for x in lesson["phrases"]]
        clips += [(x["id"], say(x), GUIDE) for p in lesson["patterns"] for x in p["examples"]]
        clips += [(x["id"], say(x), JOHN if x["speaker"] == "John" else NAM) for x in lesson["dialogue"]]
        for drill in lesson["drills"]:
            for item in (drill, drill["followUp"]):
                clips.append((item["id"], item.get("questionSay", item["question"]), JOHN))
                clips.append((item["id"] + "-sample", item.get("sampleSay", item["sample"]), NAM))
    ids = [c[0] for c in clips]
    duplicates = sorted({i for i in ids if ids.count(i) > 1})
    if duplicates:
        sys.exit(f"Trùng id: {duplicates}")
    return clips


def main():
    models = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    cache = json.loads(CACHE.read_text("utf-8")) if CACHE.exists() else {}
    clips = collect()
    kokoro = None
    made = 0
    for clip_id, text, voice in clips:
        key = hashlib.sha256(f"{voice}|{SPEED}|{text}".encode()).hexdigest()[:16]
        target = OUT / f"{clip_id}.mp3"
        if cache.get(clip_id) == key and target.exists():
            continue
        kokoro = kokoro or Kokoro(str(models / "kokoro-v1.0.onnx"), str(models / "voices-v1.0.bin"))
        samples, rate = kokoro.create(text, voice=voice, speed=SPEED, lang="en-gb")
        sf.write(str(target), samples, rate, format="MP3", subtype="MPEG_LAYER_III")
        cache[clip_id] = key
        made += 1
        print(f"{clip_id:16} {len(samples) / rate:5.1f}s  {text}")
    wanted = {c[0] for c in clips}
    cache = {k: v for k, v in cache.items() if k in wanted}
    CACHE.write_text(json.dumps(cache, indent=1, sort_keys=True), "utf-8")
    extra = [p.name for p in OUT.glob("*.mp3") if p.stem not in wanted]
    size = sum(p.stat().st_size for p in OUT.glob("*.mp3"))
    print(f"Tổng {len(clips)} câu, vừa tạo {made}, dung lượng {size / 1e6:.2f} MB")
    if extra:
        print("File không còn dùng:", extra)


if __name__ == "__main__":
    main()
