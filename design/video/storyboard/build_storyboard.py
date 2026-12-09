"""Build the arc explainer storyboard from the stage itself.

    python build_storyboard.py            # capture frames, write pages/*.png and the PDF

Every frame is a real frame of ../stage/arc-explainer.html (window.seek(t)), so the
storyboard and the video cannot drift apart. Needs Playwright (system Chrome) and Pillow.
"""
import html, json, pathlib
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
STAGE = HERE.parent / "stage" / "arc-explainer.html"
FRAMES = HERE / "frames"
PAGES = HERE / "pages"
PDF = HERE / "arc_explainer_storyboard_draft1.pdf"
DRAFT = "Draft 1 · 4 Dec 2026"

SCENES = [
    dict(id="s1", t=(0.0, 5.5), strip=(0.9, 2.0, 3.2), key=4.6,
         copy="1 in 6 older adults are bedbound in their last year of life.",
         visual="Dark brand-v2 atmosphere. “1 in 6” very large in Mint. A thin white line carries six joint rings; one ring, in Mint, stays still. Source chip under the line.",
         motion="Gradients drift slowly. The line draws itself left to right and each ring pops in as the line reaches it. Five rings ride a moving wave; around the sixth the line goes flat and the ring stays still.",
         source="JAMA Network Open, 2025: 16.6% of adults 65+ who died while living in the community were bedbound in their last year."),
    dict(id="s2", t=(5.5, 11.0), strip=(6.5, 7.6, 8.6), key=10.3,
         copy="Being bedridden creates secondary health consequences including contractures.",
         visual="The brand kit’s motion study on the dark atmosphere: thigh, knee ring, the shin’s positions fanning out, and the Clinic-blue range arc.",
         motion="The thigh drops in and the knee ring pops. The shin lines extend one by one, sweeping upward; each end circle pops as its line lands, and the blue arc grows with them. A white reading dot then travels along the arc.",
         source="Pin-up deck: Wagner et al. 2008; Neef et al. 2026."),
    dict(id="s3", t=(11.0, 15.0), strip=(11.6, 12.6, 13.6), key=14.5,
         copy="Once it sets in, it’s hard to reverse.",
         visual="The same motion study after the range is lost: two short positions left, the blue arc shrunk to a stub, the last circle greyed.",
         motion="Continues straight from scene 2, no cut. The lines retract into the knee from the top down, the arc shrinks back with them, and the reading dot slows and stops.",
         source="Needs a source before it’s final."),
    dict(id="s4", t=(15.0, 20.0), strip=(15.9, 17.0, 18.0), key=19.3,
         copy="Today, prevention depends entirely on care providers.",
         visual="The joint trace as one day, 00:00 to 24:00: flat for hours, rising only at four care visits, each with a brand ring marker. Night softly shaded. Labelled “Illustrative day”.",
         motion="The line draws across the day and each visit’s ring pops in as it passes. The long flat stretches between visits make the point.",
         source="Framing. Turning every 2 h is the standard of care (jrrdpatientrepositioning-1.pdf)."),
    dict(id="s5", t=(20.0, 23.5), strip=(20.5, 21.1, 21.9), key=23.0,
         copy="Arc changes this.",
         visual="The turn from dark to light. The light brand-v2 atmosphere and the hero’s “knee lens”: white traces that meet at a straight leg and open into a bend, with the pebble’s warm glow at the joint. The line sits in white inside the lens.",
         motion="A soft wipe sweeps the light in from the left. The traces draw on and the lens opens from straight to bent; reading dots travel along the two main traces and the joint ring pulses.",
         source="—"),
    dict(id="s6", t=(23.5, 29.0), strip=(24.2, 25.0, 26.2), key=28.3,
         copy="Arc monitors at-risk joints continuously.",
         visual="The approved in-situ render (leg flat, cushion deflated) in a rounded card. Sensor rings sit on the two pebbles; dotted links run from each pebble to the controller’s screen.",
         motion="Slow push-in on the render. The rings pop onto the pebbles and send out Mint pulses. The links draw on and Mint data dots travel from the pebbles to the controller without stopping.",
         source="CLAUDE.md; pebble firmware (angle over Bluetooth)."),
    dict(id="s7", t=(29.0, 33.0), strip=(30.0, 31.0, 31.9), key=32.7,
         copy="After two hours without movement…",
         visual="The controller render (View 3), full bleed, pushed left. A range-arc dial on a white card: “Still for” and a counter.",
         motion="Slow push-in. The Mint arc fills and the ring marker rides its end while the counter runs from 0h 00m to 2h 00m. At two hours the marker’s centre turns Sun, the only Sun in the cut, and glows.",
         source="Firmware REAL_RED = 120 min; app overdueMin = 120."),
    dict(id="s8", t=(33.0, 40.0), strip=(33.6, 34.6, 38.3), key=35.6,
         copy="a cushion passively flexes the joint, then lets it rest.",
         visual="The in-situ card again, going flat, then knee lifted, then flat. A “Shown faster” chip. The sensor rings stay on the pebbles.",
         motion="The cushion inflates while Mint air dots run down the tube into it, holds, then vents as the dots run back out. In the final this is View 12’s realistic animation; the storyboard cross-fades the two approved renders.",
         source="Firmware: 30 s fill, held up to 20 min, 15 s vent (shown faster)."),
    dict(id="s9", t=(40.0, 46.0), strip=(40.6, 41.8, 43.2), key=45.5,
         copy="Caregivers see how it’s moving, day and night.",
         visual="The app’s History screen in an iPhone. The brand joint trace, a thick Mint line with ring markers, runs behind it. The background turns from day on the left to night on the right.",
         motion="The phone rises in. The trace draws across with a ring popping at each movement, and the night gradient slides in from the right as the scene plays.",
         source="Web app: history and ward views."),
    dict(id="s10", t=(46.0, 51.0), strip=(46.7, 47.3, 48.0), key=50.5,
         copy="Arc. Movement, made visible.",
         visual="The end card from the brand’s sample slides: Forest, the Mint supergraphic, the wordmark, “Movement, made visible.”, Harvard MDE · Phygital studio · Fall 2026 and the team.",
         motion="The supergraphic draws itself as one continuous line and settles into place while the wordmark and the line rise in.",
         source="Brand kit tagline."),
]

def tc(s):
    m, sec = divmod(s, 60)
    return f"{int(m)}:{sec:04.1f}".replace(".0", "") if sec % 1 == 0 else f"{int(m)}:{sec:04.1f}"

def capture():
    FRAMES.mkdir(exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--allow-file-access-from-files"])
        pg = b.new_page(viewport={"width": 1920, "height": 1080})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(STAGE.as_uri()); pg.evaluate("window.READY"); pg.wait_for_timeout(300)
        for s in SCENES:
            for k, t in enumerate(list(s["strip"]) + [s["key"]]):
                pg.evaluate("t => window.seek(t)", t)
                name = f"{s['id']}_{'key' if k == 3 else 'abc'[k]}.jpg"
                pg.screenshot(path=str(FRAMES / name), type="jpeg", quality=90, clip={"x": 0, "y": 0, "width": 1920, "height": 1080})
        b.close()
    if errs: raise SystemExit("stage errors: " + "; ".join(errs))

CSS = """
@import url('../stage/assets/fonts/fonts.css');
*{box-sizing:border-box;margin:0}
body{background:#ddd}
.page{position:relative;width:1920px;height:1080px;background:#F1EDE4;color:#163F33;font-family:Figtree,sans-serif;overflow:hidden;page-break-after:always}
.hdr{position:absolute;left:64px;right:64px;top:30px;display:flex;justify-content:space-between;font:600 18px Figtree;letter-spacing:.12em;text-transform:uppercase;color:#2FA58A}
.hdr span:last-child{color:rgba(22,63,51,.55)}
.num{font:800 120px 'Bricolage Grotesque';letter-spacing:-.04em;color:#2FA58A;line-height:1}
.time{font:600 20px Figtree;letter-spacing:.12em;text-transform:uppercase;color:rgba(22,63,51,.6);margin-top:8px}
.copy{font:700 36px/1.12 'Bricolage Grotesque';letter-spacing:-.02em;margin-top:26px}
.lab{font:600 17px Figtree;letter-spacing:.14em;text-transform:uppercase;color:#2FA58A;margin-top:26px}
.body{font:400 20px/1.45 Figtree;color:rgba(22,63,51,.88);margin-top:6px}
.src{font:400 17px/1.4 Figtree;color:rgba(22,63,51,.6);margin-top:6px}
.frame{position:absolute;border-radius:14px;overflow:hidden;box-shadow:0 18px 40px rgba(22,63,51,.16),0 2px 6px rgba(22,63,51,.08);background:#000}
.frame img{display:block;width:100%;height:100%}
.tag{position:absolute;left:10px;top:10px;font:600 15px Figtree;letter-spacing:.1em;padding:5px 10px;border-radius:999px;background:rgba(241,237,228,.92);color:#163F33}
.arrow{position:absolute;font:600 22px Figtree;color:#2FA58A}
.sw{display:inline-flex;align-items:flex-end;width:118px;height:70px;border-radius:12px;padding:8px 10px;font:600 13px Figtree;margin-right:10px}
"""

def scene_page(i, s, total):
    a, b_ = s["t"]
    left = f"""
    <div style="position:absolute;left:64px;top:92px;width:480px">
      <div class="num">{i:02d}</div>
      <div class="time">{tc(a)} – {tc(b_)} · {b_ - a:g} s</div>
      <div class="copy">“{html.escape(s['copy'])}”</div>
      <div class="lab">Visual</div><div class="body">{html.escape(s['visual'])}</div>
      <div class="lab">Motion</div><div class="body">{html.escape(s['motion'])}</div>
      <div class="lab">Source</div><div class="src">{html.escape(s['source'])}</div>
    </div>"""
    X, Y, W = 596, 92, 1260
    H = round(W * 9 / 16)
    main = f'<div class="frame" style="left:{X}px;top:{Y}px;width:{W}px;height:{H}px"><img src="frames/{s["id"]}_key.jpg"><div class="tag">KEY FRAME · {tc(s["key"])}</div></div>'
    sw = (W - 2 * 28) / 3; sh = round(sw * 9 / 16); sy = Y + H + 22
    strip = ""
    for k, t in enumerate(s["strip"]):
        sx = X + k * (sw + 28)
        strip += f'<div class="frame" style="left:{sx:.0f}px;top:{sy}px;width:{sw:.0f}px;height:{sh}px"><img src="frames/{s["id"]}_{"abc"[k]}.jpg"><div class="tag">{tc(t)}</div></div>'
        if k < 2: strip += f'<div class="arrow" style="left:{sx + sw + 5:.0f}px;top:{sy + sh / 2 - 14:.0f}px">→</div>'
    hdr = f'<div class="hdr"><span>arc · explainer video · storyboard</span><span>{DRAFT} · {i + 1:02d} / {total:02d}</span></div>'
    return f'<section class="page">{hdr}{left}{main}{strip}</section>'

def cover(total):
    cells = ""
    cw, chh, gx, gy, x0, y0 = 332, 187, 22, 20, 64, 290
    for i, s in enumerate(SCENES):
        r, c = divmod(i, 5)
        x, y = x0 + c * (cw + gx), y0 + r * (chh + gy + 60)
        cells += f'<div class="frame" style="left:{x}px;top:{y}px;width:{cw}px;height:{chh}px"><img src="frames/{s["id"]}_key.jpg"><div class="tag">{i + 1:02d} · {tc(s["t"][0])}</div></div>'
        cells += f'<div style="position:absolute;left:{x}px;top:{y + chh + 10}px;width:{cw}px;font:600 17px/1.3 Figtree;color:rgba(22,63,51,.85)">{html.escape(s["copy"])}</div>'
    sw = "".join(f'<span class="sw" style="background:{c};color:{fg}">{n}</span>' for n, c, fg in [
        ("Forest", "#163F33", "#F1EDE4"), ("Mint", "#7BE0A6", "#163F33"), ("Teal", "#2FA58A", "#fff"),
        ("Clinic blue", "#3466D6", "#fff"), ("Sun · once", "#FFB547", "#163F33"), ("Linen", "#FAF8F3", "#163F33")])
    return f"""<section class="page">
      <div class="hdr"><span>arc · explainer video · storyboard</span><span>{DRAFT} · 01 / {total:02d}</span></div>
      <div style="position:absolute;left:64px;top:84px;font:800 104px/1 'Bricolage Grotesque';letter-spacing:-.035em">Movement, made visible.</div>
      <div style="position:absolute;left:68px;top:206px;font:400 26px Figtree;color:rgba(22,63,51,.75)">The product explainer for the final presentation · 16:9 · 51 s · on-screen text, no voice · every frame below is a real frame of the stage</div>
      {cells}
      <div style="position:absolute;left:64px;top:866px;width:900px">
        <div class="lab" style="margin-top:0">Design system</div>
        <div style="margin-top:12px">{sw}</div>
        <div class="body" style="margin-top:12px">Bricolage Grotesque ExtraBold for statements and numbers · Figtree for labels · brand-v2 gradients (dark for the problem, light for arc) · brand-kit lines, rings and supergraphic</div>
      </div>
      <div style="position:absolute;left:1010px;top:866px;width:846px">
        <div class="lab" style="margin-top:0">To decide</div>
        <div class="body" style="font-size:18px">Copy is your script word for word; the suggested fixes are still open. · The small labels (“The problem”, “How it works”, “Still for”, “Illustrative day”, “Shown faster”) aren’t in the script: keep or drop. · Scene 8 uses View 12’s animation in the final. · Scene 3 needs a source. · Music or silent.</div>
      </div>
    </section>"""

def build():
    total = len(SCENES) + 1
    doc = f"<!doctype html><html><head><meta charset='utf-8'><title>arc explainer storyboard</title><style>{CSS}</style></head><body>"
    doc += cover(total) + "".join(scene_page(i + 1, s, total) for i, s in enumerate(SCENES)) + "</body></html>"
    out = HERE / "storyboard.html"; out.write_text(doc, encoding="utf-8")
    PAGES.mkdir(exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--allow-file-access-from-files"])
        pg = b.new_page(viewport={"width": 1920, "height": 1080})
        pg.goto(out.as_uri()); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(500)
        for k, sec in enumerate(pg.query_selector_all("section.page")):
            sec.screenshot(path=str(PAGES / f"page_{k + 1:02d}.png"))
        pg.pdf(path=str(PDF), width="1920px", height="1080px", print_background=True, margin={"top": "0", "bottom": "0", "left": "0", "right": "0"})
        b.close()
    print(json.dumps({"pages": total, "pdf": PDF.name}))

if __name__ == "__main__":
    capture(); build()
