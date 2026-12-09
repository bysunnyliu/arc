"""Texting sound effects for the arc explainer: keyboard taps (several styles), 'sent' whoosh, 'received' chime.

Typing styles (TYPING):
  kenney_tick    real recorded ticks, Kenney "Interface Sounds" (CC0), tick_001/002/004
  kenney_click   real recorded clicks, same pack, click_001..005
  kenney_switch  real recorded switches, same pack, switch_001..007 (heavier)
  synth_crisp    synthesised: a very short bright 'tk' (band-passed noise around 3.5 kHz)
  synth_soft     synthesised: a muted, soft tap (like a haptic tap)
  synth_wood     synthesised: the draft-9 woody tick (~1.25 kHz), for reference
The Kenney files live in ../music/sfx/kenney_interface_sounds_CC0/ (License.txt there).
"""
import pathlib, subprocess
import numpy as np

SR = 48000
KENNEY = pathlib.Path(__file__).resolve().parent.parent / "music" / "sfx" / "kenney_interface_sounds_CC0"
IPHONE = KENNEY.parent.parent / "u_a4gfvwagf1-iphone-keyboard-typing-sound-effect-336778.mp3"   # the user's file (Pixabay)
TYPING = ["iphone", "kenney_tick", "kenney_click", "kenney_switch", "synth_crisp", "synth_soft", "synth_wood"]

_cache = {}
def load(path, ffmpeg):
    if path not in _cache:
        raw = subprocess.run([ffmpeg, "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        a = np.frombuffer(raw, dtype=np.float32).astype(float)
        nz = np.nonzero(np.abs(a) > 0.01 * np.abs(a).max())[0]          # trim leading/trailing silence
        _cache[path] = a[nz[0]:nz[-1] + 1] if len(nz) else a
    return _cache[path]

_taps = None
def iphone_taps(ffmpeg):
    """Cut every tap out of the user's iPhone keyboard recording (onset -4 ms to +110 ms), level-matched."""
    global _taps
    if _taps is None:
        raw = subprocess.run([ffmpeg, "-v", "error", "-i", str(IPHONE), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        a = np.frombuffer(raw, dtype=np.float32).astype(float)
        hop = 240; e = np.array([np.sum(a[i:i + hop] ** 2) for i in range(0, len(a) - hop, hop)]); d = 10 * np.log10(e + 1e-12)
        fl = np.maximum(0, np.diff(d)); on = []; last = -10 ** 9
        for i, v in enumerate(fl):
            if v > 9 and d[i + 1] > d.max() - 35 and (i - last) * hop / SR > 0.06: on.append((i + 1) * hop); last = i
        _taps = []
        for k, o in enumerate(on):
            j0 = max(0, o - int(0.004 * SR)); j1 = min(len(a), o + int(0.11 * SR), on[k + 1] - int(0.004 * SR) if k + 1 < len(on) else len(a))
            seg = a[j0:j1].copy(); f_in = int(0.002 * SR); f_out = min(len(seg) // 3, int(0.03 * SR))
            seg[:f_in] *= np.linspace(0, 1, f_in); seg[-f_out:] *= np.linspace(1, 0, f_out)
            _taps.append(seg / (np.abs(seg).max() + 1e-9))
    return _taps

def tap(kind, rng, ffmpeg):
    tt = lambda d: np.arange(int(d * SR)) / SR
    if kind == "iphone":
        T = iphone_taps(ffmpeg); return T[rng.integers(len(T))] * rng.uniform(0.85, 1.0)
    if kind.startswith("kenney_"):
        names = {"kenney_tick": ["tick_001", "tick_002", "tick_004"], "kenney_click": [f"click_00{i}" for i in range(1, 6)],
                 "kenney_switch": [f"switch_00{i}" for i in range(1, 8)]}[kind]
        a = load(KENNEY / f"{names[rng.integers(len(names))]}.ogg", ffmpeg)
        return a / (np.abs(a).max() + 1e-9) * rng.uniform(0.85, 1.0)
    if kind == "synth_crisp":
        t = tt(0.018); n = rng.standard_normal(len(t))
        hp = np.diff(np.concatenate([[0], n])); bp = np.convolve(hp, np.ones(3) / 3, "same")        # bright band
        ping = np.sin(2 * np.pi * rng.uniform(2300, 2600) * t) * np.exp(-t / 0.003) * 0.4
        return (bp * np.exp(-t / 0.0018) * 0.9 + ping) * rng.uniform(0.85, 1.0)
    if kind == "synth_soft":
        t = tt(0.04)
        thud = np.sin(2 * np.pi * rng.uniform(560, 680) * t) * np.exp(-t / 0.006)
        air = np.convolve(rng.standard_normal(len(t)), np.ones(20) / 20, "same") * np.exp(-t / 0.004) * 0.6
        return (thud + air) * rng.uniform(0.8, 1.0) * 0.7
    # synth_wood: the draft-9 tick
    t = tt(0.03); f1 = rng.uniform(1180, 1320); f2 = f1 * 2.14
    tone = (0.62 * np.sin(2 * np.pi * f1 * t) + 0.38 * np.sin(2 * np.pi * f2 * t)) * np.exp(-t / 0.0032)
    tr = rng.standard_normal(len(t)) * np.exp(-t / 0.0006); tr = np.diff(np.concatenate([[0], tr])) * 0.35
    return (tone + tr + np.sin(2 * np.pi * 430 * t) * np.exp(-t / 0.004) * 0.22) * rng.uniform(0.88, 1.0)

def whoosh(rng):                    # sent: a quick rising swoosh that lands on a soft pop
    d = int(0.34 * SR); tt = np.arange(d) / SR
    f = 380 + (1700 - 380) * (tt / tt[-1]) ** 1.6
    env = np.minimum(1, tt / 0.04) * np.exp(-np.maximum(0, tt - 0.12) / 0.07)
    air = np.convolve(rng.standard_normal(d), np.ones(12) / 12, "same") * env * 0.35
    pop_t = np.arange(int(0.05 * SR)) / SR
    sig = np.sin(2 * np.pi * np.cumsum(f) / SR) * env * 0.45 + air
    sig[-len(pop_t):] += np.sin(2 * np.pi * 1350 * pop_t) * np.exp(-pop_t / 0.012) * 0.6
    return sig

def chime():                        # received: two soft bell tones
    out = np.zeros(int(0.5 * SR))
    for k, (f, t0) in enumerate([(1318.5, 0.0), (1760.0, 0.11)]):
        tt = np.arange(int(0.36 * SR)) / SR
        tone = (np.sin(2 * np.pi * f * tt) + 0.25 * np.sin(2 * np.pi * 2 * f * tt)) * np.exp(-tt / 0.09) * np.minimum(1, tt / 0.004)
        i = int(t0 * SR); out[i:i + len(tone)] += tone * (0.55 if k == 0 else 0.5)
    return out

TYPING_GAIN = {"iphone": 0.34, "kenney_tick": 0.32, "kenney_click": 0.3, "kenney_switch": 0.26, "synth_crisp": 0.3, "synth_soft": 0.36, "synth_wood": 0.3}

def render(cues, dur, typing, ffmpeg, seed=7):
    """Stereo float track (n, 2) for the stage's CUES."""
    n = int(dur * SR) + SR; L = np.zeros(n); R = np.zeros(n); rng = np.random.default_rng(seed)
    def add(sig, t, pan=0.0, gain=1.0):
        i = int(t * SR); j = min(n, i + len(sig))
        if i >= n: return
        L[i:j] += sig[:j - i] * gain * (1 - max(0, pan)); R[i:j] += sig[:j - i] * gain * (1 + min(0, pan))
    for c in cues:
        if c["type"] == "typing":
            if typing == "none": continue
            t = c["t0"]
            while t < c["t1"]:
                add(tap(typing, rng, ffmpeg), t, pan=rng.uniform(-0.06, 0.06), gain=TYPING_GAIN[typing])
                t += rng.uniform(0.085, 0.14) + (rng.uniform(0.2, 0.32) if rng.random() < 0.1 else 0)
        elif c["type"] == "sent":
            add(whoosh(rng), c["t"] - 0.05, gain=0.5)
        elif c["type"] == "received":
            add(chime(), c["t"], gain=0.4)
    st = np.stack([L, R], 1)
    return st / max(1e-9, np.abs(st).max()) * 0.5
