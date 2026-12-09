"""Audition the typing sounds: one short clip of the opening (0-11 s) per style, plus a page to compare them.

    python sfx_options.py <hd_silent.mp4> [--ffmpeg <path>]
Writes ../sfx_options/option_<style>.mp4 and ../sfx_options/index.html.
"""
import json, pathlib, subprocess, sys, tempfile, wave
import numpy as np
import sfx_lib as X

HERE = pathlib.Path(__file__).resolve().parent
args = sys.argv[1:]
ffmpeg = "ffmpeg"
if "--ffmpeg" in args:
    i = args.index("--ffmpeg"); ffmpeg = args[i + 1]; del args[i:i + 2]
video = args[0]
OUT = HERE.parent / "sfx_options"; OUT.mkdir(exist_ok=True)
CLIP = 11.0

from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--allow-file-access-from-files"])
    pg = b.new_page(); pg.goto((HERE.parent / "stage" / "arc-explainer.html").as_uri())
    cues = pg.evaluate("window.CUES"); b.close()
cues = [c for c in cues if (c.get("t", c.get("t0", 99)) < CLIP)]

LABEL = {"kenney_tick": "A · Recorded tick (Kenney, CC0)", "kenney_click": "B · Recorded click (Kenney, CC0)",
         "kenney_switch": "C · Recorded switch (Kenney, CC0), heavier", "synth_crisp": "D · Crisp 'tk' (synthesised)",
         "synth_soft": "E · Soft muted tap (synthesised)", "synth_wood": "F · Draft 9's woody tick (for reference)"}
tmp = pathlib.Path(tempfile.mkdtemp())
for kind in X.TYPING:
    st = X.render(cues, CLIP, kind, ffmpeg)[: int(CLIP * X.SR)]
    with wave.open(str(tmp / f"{kind}.wav"), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(X.SR); w.writeframes((st * 32767).astype(np.int16).tobytes())
    subprocess.run([ffmpeg, "-y", "-v", "error", "-t", str(CLIP), "-i", video, "-i", str(tmp / f"{kind}.wav"), "-map", "0:v", "-map", "1:a",
                    "-vf", "scale=1280:-2", "-c:v", "libx264", "-crf", "20", "-preset", "fast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
                    "-shortest", "-movflags", "+faststart", str(OUT / f"option_{kind}.mp4")], check=True)
tiles = "\n".join(f'<figure><video src="option_{k}.mp4" controls preload="auto"></video><figcaption>{LABEL[k]}</figcaption></figure>' for k in X.TYPING)
(OUT / "index.html").write_text(f"""<!doctype html><html><head><meta charset="utf-8"><title>arc · typing sound options</title>
<style>body{{margin:0;padding:32px;background:#F1EDE4;font:16px/1.4 -apple-system,system-ui,sans-serif;color:#163F33}}
h1{{font-weight:600;font-size:22px;margin:0 0 6px}}p{{margin:0 0 20px;color:#3d5a50}}
.grid{{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}}figure{{margin:0}}video{{width:100%;border-radius:10px;background:#000}}
figcaption{{margin-top:6px;font-weight:600}}</style></head><body>
<h1>Typing sounds: pick one</h1><p>Each clip is the opening (0–11 s): keyboard taps → received chime (gray bubble), taps → sent whoosh (blue bubble). Only the taps differ.</p>
<div class="grid">{tiles}</div></body></html>""", encoding="utf-8")
print(json.dumps({"options": X.TYPING, "page": str(OUT / "index.html")}))
