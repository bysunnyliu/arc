"""Arc motion-data graphics for the final presentation (Figma).

    python build.py            # writes ../svg/*.svg, ../png/*@2x.png, ../preview/*.png

Data: arc_motion_sample_daily.csv (the web app's sample patient, Nov 8 to Dec 4 2026; same
numbers as the "arc motion data, 4 weeks" PDF). Charts are drawn by charts.js in headless
Chrome, so text is measured with the installed General Sans and Feature Deck.
"""
import csv, json, pathlib
from decimal import Decimal, ROUND_HALF_UP
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
BG = ROOT.parent.parent / "BRAND" / "brand-v2" / "compositions" / "5k" / "arc_bg_06_atmosphere_light_5k.png"

rows = [dict(date=r["date"], own=int(r["own_moves"]), helped=int(r["helped_moves"]), wakes=int(r["night_wakes"]),
             start=float(r["stretch_start_deg"]), reached=float(r["stretch_reached_deg"]))
        for r in csv.DictReader(open(HERE / "arc_motion_sample_daily.csv"))]
r1 = lambda v, q="0.1": float(Decimal(str(v)).quantize(Decimal(q), rounding=ROUND_HALF_UP))
mean = lambda a: sum(a) / len(a)
base, last = rows[:20], rows[20:]                      # baseline Nov 8-27, last 7 days Nov 28-Dec 4
def stat(key):
    b, l = mean([key(r) for r in base]), mean([key(r) for r in last]); return r1(b), r1(l), r1(l - b)
own = stat(lambda r: r["own"]); wakes = stat(lambda r: r["wakes"]); bend = stat(lambda r: r["reached"] - r["start"])
share = lambda rs: sum(r["helped"] for r in rs) / sum(r["own"] + r["helped"] for r in rs) * 100
sb, sl = r1(share(base), "1"), r1(share(last), "1")
sign = lambda v: ("+" if v > 0 else "−") + f"{abs(v):g}"
summary = {
    "tiles": [
        {"label": "Own moves per day", "value": f"{own[1]:g}", "delta": sign(own[2]), "vs": f"vs baseline {own[0]:g}", "up": own[2] > 0},
        {"label": "Share of moves with help", "value": f"{sl:g}%", "delta": f"{sign(sl - sb)} pts", "vs": f"vs baseline {sb:g}%", "up": sl > sb},
        {"label": "Night wakes per night", "value": f"{wakes[1]:g}", "delta": sign(wakes[2]), "vs": f"vs baseline {wakes[0]:g}", "up": wakes[2] > 0},
        {"label": "Knee bend gained per stretch", "value": f"{bend[1]:g}°", "delta": f"{sign(bend[2])}°", "vs": f"vs baseline {bend[0]:g}°", "up": bend[2] > 0},
    ],
    # as in the PDF's week-by-week table (awake minutes are not in the daily file)
    "weeks": [
        {"name": "Week 1", "range": "Nov 8–14", "vals": ["7", "5.4", "3.0", "1.9", "34.3", "25.5°"]},
        {"name": "Week 2", "range": "Nov 15–21", "vals": ["7", "5.0", "3.0", "1.4", "25.7", "24.2°"]},
        {"name": "Week 3", "range": "Nov 22–28", "vals": ["7", "5.9", "2.1", "1.3", "21.4", "25.1°"]},
        {"name": "Week 4", "range": "Nov 29–Dec 4", "vals": ["6", "3.5", "5.0", "3.7", "60.0", "18.3°"], "latest": True},
    ],
}
print(json.dumps(summary["tiles"], ensure_ascii=False))

for d in ("svg", "png", "preview"): (ROOT / d).mkdir(exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--allow-file-access-from-files"])
    pg = b.new_page(device_scale_factor=2)
    pg.set_content("<html><body></body></html>")
    pg.add_script_tag(path=str(HERE / "charts.js"))
    out = pg.evaluate("([r, s]) => window.buildCharts(r, s)", [rows, summary])
    for name, s in out.items():
        (ROOT / "svg" / f"{name}.svg").write_text(s, encoding="utf-8")
        w, h = int(s.split('width="')[1].split('"')[0]), int(s.split('height="')[1].split('"')[0])
        pg.set_viewport_size({"width": w, "height": h})
        pg.set_content(f'<html><body style="margin:0;background:transparent">{s}</body></html>'); pg.evaluate("document.fonts.ready")
        pg.screenshot(path=str(ROOT / "png" / f"{name}@2x.png"), omit_background=True, clip={"x": 0, "y": 0, "width": w, "height": h})
        # preview: the graphic centred on a 1920x1080 brand-light slide
        pg.set_viewport_size({"width": 1920, "height": 1080})
        tmp = ROOT / "preview" / "_slide.html"
        tmp.write_text(f'''<html><body style="margin:0;width:1920px;height:1080px;background:url('{BG.as_uri()}') center/cover">
            <div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)">{s}</div></body></html>''', encoding="utf-8")
        pg.goto(tmp.as_uri()); pg.wait_for_load_state("load"); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(150)
        tmp.unlink()
        pg.screenshot(path=str(ROOT / "preview" / f"{name}_on_slide.png"))
    b.close()
print(json.dumps(sorted(out)))
