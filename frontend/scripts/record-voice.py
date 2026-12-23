"""Records the spoken lines with Kokoro (Apache 2.0), an open voice model that runs on this computer.

Set up once, in frontend/ (about 520 MB, git-ignored):
  mkdir -p voice-model.local && cd voice-model.local
  curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
  curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
  uv venv -p 3.12 venv && uv pip install -p venv kokoro-onnx soundfile 'misaki[ja]' && cd ..
Then, after changing what the instructor says:
  voice-model.local/venv/bin/python scripts/record-voice.py          only new lines; removes unused ones
  voice-model.local/venv/bin/python scripts/record-voice.py --all    everything again
  voice-model.local/venv/bin/python scripts/record-voice.py --kana   how each Japanese line is read (check the kanji!)
"""
import json, os, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "voice-model.local"
OUT = ROOT / "public/voice"
# The instructor in the passenger seat is a man.
VOICE = {"en": ("am_michael", 0.96), "ja": ("jm_kumo", 1.0)}
CALLERS = ["jf_alpha", "jf_gongitsune", "jf_nezumi", "jf_tebukuro", "jm_kumo"]  # recordedVoice.ts
SORRY = "すみません！"
# Words the dictionary reads wrongly here, and letters.
READ = [("内輪差", "ないりんさ"), ("止まれる", "とまれる"), ("脱輪", "だつりん"), ("路外", "ろがい"), ("無灯火", "むとうか"), ("日本では", "にほんでは"),
        ("次の角", "次のかど"), ("角を", "かどを"), ("角の", "かどの"), ("では、かど", "では、かど"), ("Enter", "エンター"),
        ("S", "エス"), ("A", "エー"), ("B", "ビー"), ("C", "シー"), ("D", "ディー"), ("P", "ピー"), ("L", "エル"), ("K", "ケー"), ("X", "エックス"), ("Z", "ゼット")]

# The dictionary writes a few sounds with characters this model does not know, and would leave them out.
SOUNDS = {"g": "ɡ", "ᶄ": "kʲ", "ᶃ": "ɡʲ", "ᶀ": "bʲ", "ᶈ": "pʲ", "ᶆ": "mʲ", "ᶉ": "ɾʲ", "ᶁ": "dʲ", "ƫ": "tʲ", "K": "kw", "G": "ɡw"}


def reading(t):
    for a, b in READ:
        t = t.replace(a, b)
    return re.sub(r"(?<=[ぁ-んァ-ヶー一-龥]) (?=[ぁ-んァ-ヶー一-龥])", "", t)


def lines():
    return json.loads(subprocess.run(["node", "scripts/voice-lines.mjs"], cwd=ROOT, check=True, capture_output=True, text=True).stdout)


def main():
    import pyopenjtalk
    todo = lines()
    if "--kana" in sys.argv:
        for x in todo["ja"]:
            print(x["text"], "|", pyopenjtalk.g2p(reading(x["text"]), kana=True))
        return
    import numpy as np, soundfile as sf
    from kokoro_onnx import Kokoro
    from misaki.ja import JAG2P

    k = Kokoro(str(MODEL / "kokoro-v1.0.onnx"), str(MODEL / "voices-v1.0.bin"))
    ja = JAG2P(version="pyopenjtalk")

    def say(text, lang, voice, speed, file):
        t = text if re.search(r"[.!?。！？]$", text) else text + ("." if lang == "en" else "。")
        if lang == "ja":
            ps = ja(reading(t))[0]
            ps = ps[: len(ps) // 2]  # the second half is a pitch track that this model does not use
            ps = "".join(SOUNDS.get(c, c) for c in ps)
            unknown = {c for c in ps if c not in k.tokenizer.vocab}
            if unknown:
                sys.exit(f"sounds the model does not know: {unknown} in {text}")
            a, sr = k.create(ps, voice, speed, is_phonemes=True)
        else:
            a, sr = k.create(t, voice, speed, lang="en-us" if voice[0] == "a" else "en-gb")
        a = np.asarray(a, dtype=np.float64).squeeze()
        # Trim the silence, even out the loudness, and round off the ends.
        n = sr // 100
        rms = np.sqrt(np.convolve(a**2, np.ones(n) / n, "same"))
        loud = np.flatnonzero(rms > max(0.004, rms.max() * 0.02))
        a = a[max(0, loud[0] - 3 * n) : loud[-1] + 6 * n]
        active = rms[rms > rms.max() * 0.1]
        a *= min(0.12 / np.sqrt(np.mean(active**2)), 0.89 / np.abs(a).max())
        f = np.linspace(0, 1, n)
        a[:n] *= f
        a[-n:] *= f[::-1]
        file.parent.mkdir(parents=True, exist_ok=True)
        sf.write(file, a, sr, format="MP3", subtype="MPEG_LAYER_III", bitrate_mode="CONSTANT", compression_level=0.75)
        return len(a) / sr

    only = [a for a in sys.argv[1:] if not a.startswith("--")]  # ids or languages, for a sample
    part, parts = map(int, os.environ.get("PART", "0/1").split("/"))  # to share the work
    for v in CALLERS:
        f = OUT / "people" / f"{v}.mp3"
        if part == 0 and (not f.exists() or "--all" in sys.argv):
            print(v, round(say(SORRY, "ja", v, 1.05, f), 2))
    for lang, items in todo.items():
        for i, x in enumerate(items):
            f = OUT / lang / f"{x['id']}.mp3"
            if i % parts != part or (f.exists() and "--all" not in sys.argv) or (only and x["id"] not in only and lang not in only):
                continue
            print(lang, x["id"], round(say(x["text"], lang, *VOICE[lang], f), 2), x["text"], flush=True)
    if parts == 1 and not only:
        index(todo)


def index(todo):
    """Drop recordings nobody speaks any more and list the rest for the game."""
    have = {}
    for lang, items in todo.items():
        want = {x["id"] for x in items}
        for f in (OUT / lang).glob("*.mp3"):
            if f.stem not in want:
                f.unlink()
        have[lang] = sorted(f.stem for f in (OUT / lang).glob("*.mp3"))
    (ROOT / "src/features/simulation/recordedLines.json").write_text(json.dumps(have, separators=(",", ":")) + "\n")
    print({k: len(v) for k, v in have.items()})


main()
