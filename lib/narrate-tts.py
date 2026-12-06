#!/usr/bin/env python3
"""Narration clips: the voice side. Run by lib/narrate.mjs with a Python that has mlx-audio and its Kokoro model
(EVERY_ROAD_TTS_PYTHON); not run by hand.

  <python> narrate-tts.py say <job.json>       record every item to a wav; one JSON line per item on stdout
  <python> narrate-tts.py phonemes <job.json>  what the voice will say for each item, as phonemes (no sound)

job.json: { "voice": { "voice": "af_heart", "speed": 1, "lang": "a" }, "items": [ { "key", "text", "wav" } ] }

Kokoro-82M through mlx-audio, on this machine: no service, no key, no fee. Nothing about the job goes out to the
network (the caller sets HF_HUB_OFFLINE: the model must already be on the machine).
"""
from __future__ import annotations
import json, re, sys, time
from pathlib import Path

sys.dont_write_bytecode = True
import numpy as np, soundfile as sf                 # noqa: E402

MODEL = "mlx-community/Kokoro-82M-bf16"
SR = 24000
LEAD, TAIL = 0.060, 0.150                           # silence kept before and after the words, in seconds

ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()
def num_words(n: int) -> str:
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + ("" if n % 10 == 0 else "-" + ONES[n % 10])
    if n < 1000: return ONES[n // 100] + " hundred" + ("" if n % 100 == 0 else " and " + num_words(n % 100))
    return str(n)

# Words the voice's own dictionary gets wrong, and how they are said (the voice's phonemes, American). Each is handed
# to the voice as [word](/phonemes/), which it reads as given. Only the voice's copy changes; the key never does.
#   breathed: the dictionary has the noun's vowel (bɹˈɛθt, "brethd"); the verb is /briːðd/.
#   The sounds in a picture book, which the dictionary spells out letter by letter or reads as a word: zzz was
#   "zee zee zee", Shhh was "ess aitch aitch aitch", Mmf was "em em ef", Mehhh was "may". A run of the one sound is
#   held longer than a length mark (ː) makes it (measured: the mark gave a shorter hiss than none).
SAY_AS = {
    "breathed": "bɹˈiðd",
    "zzz": "zzzzz",
    "shh": "ʃʃʃ", "shhh": "ʃʃʃʃ", "shhhh": "ʃʃʃʃʃ",
    "mmf": "mˈʌmf", "mmmf": "mˈʌmf",
    "mehhh": "mˈɛ", "meh": "mˈɛ",
}
SAY_AS_RE = re.compile(r"\b(" + "|".join(map(re.escape, SAY_AS)) + r")\b", re.IGNORECASE)

def say_text(text: str) -> str:
    """The game's words -> what the voice is given. The words never change; only how they are written for the voice."""
    t = text.replace("’", "'").replace("‘", "'")
    t = re.sub(r"\s+(?:—|–)\s+|(?<=\w)—(?=\w)", ", ", t)          # an aside: a comma
    t = re.sub(r"(?:\.{3}|…)\s*$", ".", t)                          # trailing off at the end: a full stop
    t = re.sub(r"\s*(?:\.{3}|…)\s*", ", ", t)                       # a hesitation inside a sentence: a comma
    t = re.sub(r"\b\d{1,3}\b", lambda m: num_words(int(m[0])), t)  # digits in narration are rushed: words
    t = re.sub(r"\b[A-Z][A-Z']+\b", lambda m: m[0] if m[0] == "I" else m[0].capitalize(), t)   # a word in capitals is read as a word
    t = re.sub(r"[*_]", "", t)
    t = re.sub(r"\s{2,}", " ", t).strip()
    if t and t[-1] not in ".!?:”\"'": t += "."
    t = SAY_AS_RE.sub(lambda m: f"[{m[0]}](/{SAY_AS[m[0].lower()]}/)", t)
    return t

def trim(a: np.ndarray, sr: int) -> np.ndarray:
    """Cut to the words: LEAD of silence before the first sound, TAIL after the last, 4 ms fades at both ends."""
    if not len(a): return a
    win = max(1, int(sr * 0.010)); n = len(a) // win
    if n < 3: return a
    env = np.sqrt((a[: n * win].reshape(n, win) ** 2).mean(axis=1))
    thr = max(env.max() * 10 ** (-42 / 20), 1e-4)
    hot = np.nonzero(env > thr)[0]
    if not len(hot): return a
    i0, i1 = hot[0] * win, min(len(a), (hot[-1] + 1) * win)
    lead, tail = int(sr * LEAD), int(sr * TAIL)
    body = a[max(0, i0 - lead): min(len(a), i1 + tail)]
    pad0 = max(0, lead - i0); pad1 = max(0, (i1 + tail) - len(a))
    out = np.concatenate([np.zeros(pad0, np.float32), body, np.zeros(pad1, np.float32)]).astype(np.float32)
    f = min(int(sr * 0.004), len(out) // 4)
    if f > 1: out[:f] *= np.linspace(0, 1, f, dtype=np.float32); out[-f:] *= np.linspace(1, 0, f, dtype=np.float32)
    return out

def emit(o): print(json.dumps(o, ensure_ascii=False), flush=True)

def cmd_say(job):
    from mlx_audio.tts.utils import load_model
    model = load_model(MODEL)
    v = job["voice"]; voice, speed, lang = v["voice"], float(v.get("speed") or 1), v.get("lang") or v["voice"][0]
    for it in job["items"]:
        text = say_text(it["text"]); t0 = time.time(); err = None
        for attempt in range(6):                    # the GPU may be shared: wait and try again, never kill anything
            try:
                a = np.concatenate([np.array(r.audio) for r in model.generate(text, voice=voice, speed=speed, lang_code=lang)]).astype(np.float32)
                break
            except Exception as e:                  # noqa: BLE001
                err = f"{type(e).__name__}: {e}"; print(f"  {it['key']}: {err}; waiting to try again", file=sys.stderr, flush=True)
                time.sleep(20 * (attempt + 1))
        else:
            emit(dict(key=it["key"], error=err)); continue
        a = trim(a, SR)
        Path(it["wav"]).parent.mkdir(parents=True, exist_ok=True)
        sf.write(it["wav"], a, SR, subtype="PCM_16")
        emit(dict(key=it["key"], wav=it["wav"], sec=round(len(a) / SR, 3), say=text, took=round(time.time() - t0, 2)))

def cmd_text(job):
    for it in job["items"]: emit(dict(key=it["key"], say=say_text(it["text"])))

def cmd_phonemes(job):
    """What the voice will say, as phonemes, with the same reader mlx-audio builds for Kokoro (no sound is made)."""
    from misaki import en, espeak
    lang = (job.get("voice") or {}).get("lang") or "a"
    try: fallback = espeak.EspeakFallback(british=lang == "b")
    except Exception: fallback = None              # noqa: BLE001  (no espeak: the dictionary alone)
    g2p = en.G2P(trf=False, british=lang == "b", fallback=fallback, unk="")
    for it in job["items"]:
        say = say_text(it["text"]); ps, _ = g2p(say)
        emit(dict(key=it["key"], say=say, phonemes=ps))

if __name__ == "__main__":
    job = json.loads(Path(sys.argv[2]).read_text())
    {"say": cmd_say, "text": cmd_text, "phonemes": cmd_phonemes}[sys.argv[1]](job)
