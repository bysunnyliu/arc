"""Sound for the arc explainer: music bed + texting sound effects, muxed onto a rendered video.

    python make_audio.py <video.mp4> <out.mp4> [--music <file>] [--offset <s>] [--stage arc-explainer.html]

- Reads window.CUES and window.DUR from the stage (headless Chrome), so the sounds land on the
  exact frames: 'typing' (t0..t1), 'sent' (t) and 'received' (t).
- The sound effects are synthesised here (soft keyboard clicks, a short whoosh, a two-note chime),
  so there are no licences to clear. They are original sounds, not copies of Apple's.
- Music: trimmed from --offset, faded in and out, normalised to about -19 LUFS under the effects.
Needs numpy, playwright and an ffmpeg (imageio-ffmpeg's binary works).
"""
import json, pathlib, subprocess, sys, tempfile, wave
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
args = sys.argv[1:]
def opt(name, default=None):
    if name in args:
        i = args.index(name); v = args[i + 1]; del args[i:i + 2]; return v
    return default
music = opt("--music", str(HERE.parent / "music" / "wavecont-uplifting-corporate-208248.mp3"))
music_at = float(opt("--music-at", "26.6"))   # music starts with arc; before that, only the texting sounds
lufs = opt("--lufs", "-20")
offset = float(opt("--offset", "0"))
drop = opt("--drop", None)            # 'auto' or seconds into the track: its first big hit
drop_at = float(opt("--drop-at", "27.6"))   # video time it must land on (the arc logo appears at 27.6 s)
stage = opt("--stage", "arc-explainer.html")
typing = opt("--typing", "iphone")   # see sfx_lib.TYPING; "none" for no taps
ffmpeg = opt("--ffmpeg", None)
t_to = opt("--to", None)
video, out = args[0], args[1]
if ffmpeg is None:
    try:
        import imageio_ffmpeg; ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        ffmpeg = "ffmpeg"

from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--allow-file-access-from-files"])
    pg = b.new_page()
    pg.goto((HERE.parent / "stage" / stage).as_uri())
    cues, dur = pg.evaluate("[window.CUES, window.DUR]")
    b.close()
if t_to: dur = float(t_to)

SR = 48000
if drop and music.lower() != "none":   # line the track's drop up with the logo
    raw = subprocess.run([ffmpeg, "-v", "error", "-i", music, "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], capture_output=True, check=True).stdout
    a_ = np.frombuffer(raw, dtype=np.int16).astype(float) / 32768
    if drop == "auto":
        hop = 400; rms = np.sqrt(np.convolve(a_ ** 2, np.ones(hop) / hop, "same"))[::hop]          # 50 ms frames
        db = 20 * np.log10(rms + 1e-6); jump = np.array([db[i] - db[max(0, i - 40):i].mean() if i > 4 else 0 for i in range(len(db))])
        lim = min(len(jump), int(30 / 0.05)); k = int(np.argmax(jump[:lim])); drop_t = k * 0.05
        print(f"auto drop at {drop_t:.2f} s into the track (+{jump[k]:.1f} dB over the previous 2 s)")
    else:
        drop_t = float(drop)
    offset = max(0.0, drop_t - (drop_at - music_at))
    if drop_t < drop_at - music_at: music_at = drop_at - drop_t       # very short intro: start a little earlier
import sfx_lib as X
st = X.render(cues, dur, typing, ffmpeg)
tmp = pathlib.Path(tempfile.mkdtemp())
with wave.open(str(tmp / "sfx.wav"), "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype(np.int16).tobytes())

mlen = max(0.1, dur - music_at); fade_out = max(0, mlen - 2.5); ms = int(music_at * 1000)
if music.lower() == "none":   # texting sounds only
    cmd = [ffmpeg, "-y", "-v", "error", "-i", video, "-i", str(tmp / "sfx.wav"), "-filter_complex", f"[1:a]aresample={SR},apad=whole_dur={dur}[a]",
           "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out]
    subprocess.run(cmd, check=True); print(json.dumps({"out": out, "cues": len(cues), "dur": dur, "music": None})); sys.exit(0)
cmd = [ffmpeg, "-y", "-v", "error", "-i", video,
       "-ss", str(offset), "-t", str(mlen), "-i", music, "-i", str(tmp / "sfx.wav"),
       "-filter_complex",
       f"[1:a]asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.6,afade=t=out:st={fade_out:.2f}:d=2.5,loudnorm=I={lufs}:TP=-2:LRA=11,aresample={SR},adelay={ms}|{ms},apad=whole_dur={dur}[m];"
       f"[2:a]aresample={SR},apad=whole_dur={dur}[s];[m][s]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95[a]",
       "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out]
subprocess.run(cmd, check=True)
print(json.dumps({"out": out, "cues": len(cues), "dur": dur, "music": pathlib.Path(music).name, "music_at": music_at, "music_offset": offset}))
