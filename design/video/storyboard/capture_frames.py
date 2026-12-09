"""Capture frames from a seek(t) stage with headless Chrome (Playwright, system Chrome).

    python capture_frames.py <out_dir> <t1> [t2 ...]          # one PNG per time, 1920x1080
    python capture_frames.py <out_dir> --stills                # the stage's window.STILLS
    python capture_frames.py <out_dir> --fps 12 --scale 0.5    # every frame (animatic), half size

Options: --stage <file in ../stage> (default arc-explainer.html), --scale <device scale>, --jpg.
"""
import sys, json, pathlib
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
args = sys.argv[1:]
def opt(name, default=None):
    if name in args:
        i = args.index(name); v = args[i + 1]; del args[i:i + 2]; return v
    return default
stage = opt("--stage", "arc-explainer.html")
scale = float(opt("--scale", "1"))
fps = opt("--fps")
t_to = opt("--to")
jpg = "--jpg" in args
if jpg: args.remove("--jpg")
stills = "--stills" in args
if stills: args.remove("--stills")
out = pathlib.Path(args[0]); out.mkdir(parents=True, exist_ok=True)
times = [float(a) for a in args[1:]]

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--allow-file-access-from-files"])
    pg = b.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=scale)
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" else None)
    pg.goto((HERE.parent / "stage" / stage).as_uri())
    pg.evaluate("window.READY")
    pg.wait_for_timeout(300)
    dur = pg.evaluate("window.DUR")
    if stills:
        jobs = [(s["name"], s["t"]) for s in pg.evaluate("window.STILLS")]
    elif fps:
        n = int(round((float(t_to) if t_to else dur) * float(fps)))
        jobs = [(f"f_{i:05d}", i / float(fps)) for i in range(n)]
    else:
        jobs = [(f"t{t:06.2f}", t) for t in times]
    for name, t in jobs:
        pg.evaluate("t => window.seek(t)", t)
        pg.screenshot(path=str(out / f"{name}.{'jpg' if jpg else 'png'}"), clip={"x": 0, "y": 0, "width": 1920, "height": 1080}, **({"type": "jpeg", "quality": 90} if jpg else {}))
    b.close()
print(json.dumps({"frames": len(jobs), "dur": dur, "errors": errs[:10]}))
