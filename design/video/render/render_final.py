"""Final, high-quality render of a seek(t) stage: lossless 2x frames streamed into two encodes.

    python render_final.py <out_basename> [--stage arc-explainer.html] [--fps 30] [--ffmpeg <path>] [--from s] [--to s]

Every frame is captured at device scale 2 (3840x2160) as PNG and piped straight into ffmpeg
(no intermediate files), which writes:
  <out_basename>_3840x2160.mp4   4K master (H.264 High, crf 14, BT.709)
  <out_basename>_1920x1080.mp4   1080p, supersampled from the 2x frames (lanczos), crf 12, BT.709
Both are silent; add the sound with make_audio.py.
"""
import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
args = sys.argv[1:]
def opt(name, default=None):
    if name in args:
        i = args.index(name); v = args[i + 1]; del args[i:i + 2]; return v
    return default
stage = opt("--stage", "arc-explainer.html"); fps = float(opt("--fps", "30")); ffmpeg = opt("--ffmpeg", "ffmpeg")
t_from = float(opt("--from", "0")); t_to = opt("--to")
base = args[0]

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--allow-file-access-from-files"])
    pg = b.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=2)
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto((HERE.parent / "stage" / stage).as_uri()); pg.evaluate("window.READY"); pg.wait_for_timeout(500)
    dur = pg.evaluate("window.DUR"); end = float(t_to) if t_to else dur
    i0, i1 = int(round(t_from * fps)), int(round(end * fps))
    vf = ("[0:v]split=2[a][b];"
          "[a]scale=3840:2160:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p[v4];"
          "[b]scale=1920:1080:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p[v2]")
    tags = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart"]
    cmd = [ffmpeg, "-y", "-v", "error", "-f", "image2pipe", "-framerate", str(fps), "-c:v", "png", "-i", "-", "-filter_complex", vf,
           "-map", "[v4]", "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-profile:v", "high", "-level", "5.2", *tags, f"{base}_3840x2160.mp4",
           "-map", "[v2]", "-c:v", "libx264", "-preset", "slow", "-crf", "12", "-profile:v", "high", "-level", "4.2", *tags, f"{base}_1920x1080.mp4"]
    enc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    t0 = time.time()
    for i in range(i0, i1):
        pg.evaluate("t => window.seek(t)", i / fps)
        enc.stdin.write(pg.screenshot(type="png", clip={"x": 0, "y": 0, "width": 1920, "height": 1080}))
        if (i - i0) % 150 == 0:
            done = i - i0 + 1; rate = done / max(1e-6, time.time() - t0)
            print(f"frame {i}/{i1}  {rate:.2f} fps  eta {(i1 - i) / rate / 60:.1f} min", flush=True)
    enc.stdin.close(); enc.wait(); b.close()
print(json.dumps({"frames": i1 - i0, "dur": end - t_from, "fps": fps, "errors": errs[:5], "out": [f"{base}_3840x2160.mp4", f"{base}_1920x1080.mp4"]}))
