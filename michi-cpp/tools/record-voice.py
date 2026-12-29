"""Records the instructor's new sentences with Kokoro (Apache 2.0), an open voice model that runs on this computer.

Set it up once (about 520 MB, git-ignored), in frontend/:
  mkdir -p voice-model.local && cd voice-model.local
  curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
  curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
  uv venv -p 3.12 venv && uv pip install -p venv kokoro-onnx soundfile 'misaki[ja]'
Then, in michi-cpp/:
  tests/run.sh && ../frontend/voice-model.local/venv/bin/python tools/record-voice.py [--kana]
Only sentences without a recording are made. --kana shows how the Japanese is read.
"""
import re, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
MODEL = HERE.parent / "frontend/voice-model.local"
OUT = HERE / "assets/voice"
VOICE = {"en": ("am_michael", 0.96), "ja": ("jm_kumo", 1.0)}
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


def speakable(s, ja):  # as in src/audio.mm
    if not ja:
        s = re.sub("止まれ(?= sign)", "stop", s).replace("止まれ", "the stop sign")
    s = re.sub(r"(\d)\s*[–-]\s*(\d)", r"\1から\2" if ja else r"\1 to \2", s)
    s = re.sub(r"(\d)\s*km/h", r"\1キロ" if ja else r"\1 kilometres per hour", s)
    s = re.sub(r"(\d)\s*m\b", r"\1メートル" if ja else r"\1 metres", s)
    s = re.sub(r"[（(][^）)]*[）)]", "", s)
    return re.sub(r"\s{2,}", " ", s).strip()


def ident(t):
    h = 2166136261
    for b in t.encode():
        h = ((h ^ b) * 16777619) & 0xFFFFFFFF
    return f"{h:08x}"


def main():
    todo = {}
    for l in subprocess.run([HERE / "build/sim_test", "--lines"], check=True, capture_output=True, text=True).stdout.splitlines():
        for lang, t in zip(("ja", "en"), l.split("\t")):
            for x in re.split(r"(?<=[。！？])" if lang == "ja" else r"(?<=[.!?])\s+", speakable(t, lang == "ja")):
                if x.strip() and not (OUT / lang / f"{ident(x.strip())}.mp3").exists():
                    todo[(lang, x.strip())] = 1
    print(len(todo), "to record")
    import pyopenjtalk

    if "--kana" in sys.argv:
        for lang, t in todo:
            if lang == "ja":
                print(t, "|", pyopenjtalk.g2p(reading(t), kana=True))
        return
    import numpy as np, soundfile as sf
    from kokoro_onnx import Kokoro
    from misaki.ja import JAG2P

    k = Kokoro(str(MODEL / "kokoro-v1.0.onnx"), str(MODEL / "voices-v1.0.bin"))
    ja = JAG2P(version="pyopenjtalk")
    for lang, t in todo:
        v, speed = VOICE[lang]
        if lang == "ja":
            ps = ja(reading(t))[0]
            ps = "".join(SOUNDS.get(c, c) for c in ps[: len(ps) // 2])
            a, sr = k.create(ps, v, speed, is_phonemes=True)
        else:
            a, sr = k.create(t, v, speed, lang="en-us")
        a = np.asarray(a, dtype=np.float64).squeeze()
        n = sr // 100
        rms = np.sqrt(np.convolve(a**2, np.ones(n) / n, "same"))
        loud = np.flatnonzero(rms > max(0.004, rms.max() * 0.02))
        a = a[max(0, loud[0] - 3 * n) : loud[-1] + 6 * n]
        active = rms[rms > rms.max() * 0.1]
        a *= min(0.12 / np.sqrt(np.mean(active**2)), 0.89 / np.abs(a).max())
        f = np.linspace(0, 1, n)
        a[:n] *= f
        a[-n:] *= f[::-1]
        sf.write(OUT / lang / f"{ident(t)}.mp3", a, sr, format="MP3", subtype="MPEG_LAYER_III", bitrate_mode="CONSTANT", compression_level=0.75)
        print(lang, round(len(a) / sr, 1), t, flush=True)


main()
