"""arc product-photo polish: the DSCF7449 retouch as a reusable, non-generative pipeline.

    python arc_polish.py photo1.JPG [photo2.JPG ...] [--out DIR] [--grade] [--seed X,Y] [--backdrop 245] [--falloff 0.30]

For each photo it writes <name>_arc.tif (and <name>_arc_mask.jpg, to check what it treated as backdrop):
  1. Mixed-light cast: the smooth colour cast of the white backdrop is measured and divided out of
     the whole frame (flat-field white balance), so products and backdrop are neutral everywhere.
  2. Backdrop: falloff evened toward clean white (keeps a soft gradient and the contact shadows),
     leftover colour removed. The backdrop is found by flood-filling from the frame edges, stopped
     by edges, so it never touches the products.
  3. Purple fringing removed; near-white plastic neutralised (pink, blue and warm tints);
     warm/red spill on the bright floor right at the product bases neutralised.
  4. Light luminance sharpening on the products only.
  --grade   also applies arc_look_grade.cube (the deck's tone curve + vibrance) for a finished image.
            Without it, the output matches the 'Retouch' layer; put the Tone curve / Vibrance on top in Photoshop.
  --masks DIR  use <stem>_subject.png masks from DIR (white = products/hands; e.g. Photoshop Select Subject)
  --offpaper  replace hard-edged dark areas at the frame edge (beyond the paper) with clean backdrop
  --seed X,Y  extra backdrop seed as fractions of width/height, for backdrop enclosed by a product
            (e.g. inside the controller's handle loop: --seed 0.645,0.31 for a DSCF7449-like framing).
  --backdrop  target backdrop level (sRGB 0-255) at its average brightness; --falloff keeps that share of the
            original light falloff (0 = perfectly flat, 1 = untouched).
Every output pixel is the input pixel with colour/tone maths applied; nothing is generated.
Needs: numpy, opencv-python-headless.
"""
import sys, pathlib, numpy as np, cv2

HERE = pathlib.Path(__file__).resolve().parent
args = sys.argv[1:]
def opt(name, default=None, multi=False):
    vals = []
    while name in args:
        i = args.index(name); vals.append(args[i + 1]); del args[i:i + 2]
    return vals if multi else (vals[-1] if vals else default)
def flag(name):
    if name in args: args.remove(name); return True
    return False
OUT = pathlib.Path(opt("--out", "arc_polished")); GRADE = flag("--grade")
SEEDS = [tuple(float(v) for v in s.split(",")) for s in opt("--seed", multi=True)]
BACK, FALL = float(opt("--backdrop", "245")), float(opt("--falloff", "0.30"))
TOL = float(opt("--tol", "2.5")); MASKS = opt("--masks"); OFFPAPER = flag("--offpaper")
FILES = args
OUT.mkdir(parents=True, exist_ok=True)

def dec(x): return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4).astype(np.float32)
def enc(x): x = np.clip(x, 0, 1); return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055).astype(np.float32)
def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def backdrop_mask(bgr):
    H, W = bgr.shape[:2]; sm = cv2.resize(bgr, (W // 4, H // 4), interpolation=cv2.INTER_AREA); h, w = sm.shape[:2]
    blur = cv2.GaussianBlur(sm, (0, 0), 1.6)
    lab = cv2.cvtColor(cv2.GaussianBlur(sm, (0, 0), 1.0), cv2.COLOR_BGR2LAB)
    edges = cv2.Canny(lab[..., 0], 5, 14) | cv2.Canny(lab[..., 1], 5, 14) | cv2.Canny(lab[..., 2], 5, 14)
    mask = np.zeros((h + 2, w + 2), np.uint8); mask[1:-1, 1:-1][cv2.dilate(edges, np.ones((2, 2), np.uint8)) > 0] = 1
    step = max(10, w // 55)
    seeds = [(x, 0) for x in range(0, w, step)] + [(x, h - 1) for x in range(0, w, step)] + [(0, y) for y in range(0, h, step)] + [(w - 1, y) for y in range(0, h, step)]
    seeds += [(int(x * (w - 1)), int(y * (h - 1))) for x, y in SEEDS]
    for sd in seeds:
        if mask[sd[1] + 1, sd[0] + 1] == 0:
            cv2.floodFill(blur, mask, sd, 0, (TOL,) * 3, (TOL,) * 3, 4 | cv2.FLOODFILL_MASK_ONLY | (255 << 8))
    bg = np.where(mask[1:-1, 1:-1] == 255, 255, 0).astype(np.uint8)
    bg = cv2.dilate(bg, np.ones((3, 3), np.uint8)); bg = cv2.morphologyEx(bg, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    n, lab_, st, _ = cv2.connectedComponentsWithStats(255 - bg, 8)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < (w * h) * 1e-4: bg[lab_ == i] = 255
    return bg

def load_cube(path):
    rows = [l.split() for l in open(path) if l[:1].isdigit() or l[:1] == "-" or (l[:1] == "0")]
    rows = [r for r in rows if len(r) == 3]; n = round(len(rows) ** (1 / 3))
    return np.array(rows, np.float32).reshape(n, n, n, 3)        # [b][g][r]

def apply_cube(s, lut):                                             # s: sRGB float HxWx3 in 0..1, trilinear, in chunks
    n = lut.shape[0]; out = np.empty_like(s); flat = s.reshape(-1, 3); o = out.reshape(-1, 3)
    for a in range(0, len(flat), 2_000_000):
        p = np.clip(flat[a:a + 2_000_000], 0, 1) * (n - 1); i0 = np.minimum(p.astype(np.int32), n - 2); f = p - i0
        r0, g0, b0 = i0[:, 0], i0[:, 1], i0[:, 2]; fr, fg, fb = f[:, :1], f[:, 1:2], f[:, 2:]
        c = 0
        for db, wb in ((0, 1 - fb), (1, fb)):
            for dg, wg in ((0, 1 - fg), (1, fg)):
                for dr, wr in ((0, 1 - fr), (1, fr)):
                    c = c + wb * wg * wr * lut[b0 + db, g0 + dg, r0 + dr]
        o[a:a + 2_000_000] = c
    return out

def subject_mask(path, shape):
    """Optional external subject mask (white = products/hands), e.g. from Photoshop's Select Subject:
    <masks dir>/<stem>_subject.png. It only decides where edits go; it adds no pixels."""
    if not MASKS: return None
    f = pathlib.Path(MASKS) / f"{path.stem}_subject.png"
    if not f.exists(): return None
    m = cv2.imread(str(f), cv2.IMREAD_GRAYSCALE); H, W = shape
    return cv2.resize(m, (W // 4, H // 4), interpolation=cv2.INTER_AREA)

def polish(path):
    bgr = cv2.imread(str(path), cv2.IMREAD_COLOR); H, W = bgr.shape[:2]; sc = W / 8746
    sub = subject_mask(path, (H, W))
    if sub is not None:
        bgq = np.where(sub < 96, 255, 0).astype(np.uint8)              # backdrop = not subject
    else:
        bgq = backdrop_mask(bgr)
    img = dec(bgr[..., ::-1].astype(np.float32) / 255)
    # 1. cast field (1/16 res)
    w16, h16 = W // 16, H // 16; small = cv2.resize(img, (w16, h16), interpolation=cv2.INTER_AREA)
    ek = max(9, int(bgq.shape[1] * 0.023)) | 1
    base16 = cv2.resize(cv2.erode(bgq, np.ones((ek, ek), np.uint8)), (w16, h16), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    base16 = (base16 > 0.99).astype(np.float32)
    if base16.mean() < 0.02: raise SystemExit(f"{path.name}: almost no clean backdrop found; is this a backdrop shot?")
    s16 = enc(small) * 255; eps = 1e-6
    Y16 = 0.2126 * small[..., 0] + 0.7152 * small[..., 1] + 0.0722 * small[..., 2]
    s1, s2 = max(2, w16 * 0.008), max(8, w16 * 0.073)
    g = lambda a_, s_: cv2.GaussianBlur(a_, (0, 0), s_, borderType=cv2.BORDER_REFLECT)
    def field(v, m):
        vmed = float(np.median(v[m > 0.5])); k_ = 1e-3                    # falls back to the median where there is no backdrop nearby
        m1, m2 = g(m, s1), g(m, s2)
        f1 = (g(v * m, s1) + k_ * vmed) / (m1 + k_); f2 = (g(v * m, s2) + k_ * vmed) / (m2 + k_)
        al = np.clip(m1 / 0.5, 0, 1); return al * f1 + (1 - al) * f2
    lr = np.log((small[..., 0] + eps) / (small[..., 1] + eps)); lb = np.log((small[..., 2] + eps) / (small[..., 1] + eps)); lY = np.log(Y16 + eps)
    # local colour spill = backdrop pixels far from the backdrop's own typical colour (relative, works for warm and cool shoots)
    rg, bg_ = s16[..., 0] - s16[..., 1], s16[..., 2] - s16[..., 1]
    mrg, mbg = np.median(rg[base16 > 0]), np.median(bg_[base16 > 0])
    near_subj = cv2.distanceTransform(cv2.resize(bgq, (w16, h16), interpolation=cv2.INTER_NEAREST), cv2.DIST_L2, 3) < 0.05 * w16
    m16 = base16 * (((np.abs(rg - mrg) < 16) & (np.abs(bg_ - mbg) < 16)) | ~near_subj)   # spill only matters right beside the products
    # off-paper: backdrop-mask areas much darker than the paper around them, touching the frame edge, away from the products
    fY0 = np.exp(field(lY, m16))
    dark = ((Y16 / np.maximum(fY0, 1e-4)) < 0.5) & (base16 > 0)
    n, lab, st, _ = cv2.connectedComponentsWithStats(dark.astype(np.uint8), 8)
    offp = np.zeros((h16, w16), np.uint8)
    dist = cv2.distanceTransform(cv2.resize(bgq, (w16, h16), interpolation=cv2.INTER_NEAREST), cv2.DIST_L2, 3)
    for i in range(1, n):
        x, y, ww, hh, area = st[i]
        touches = x == 0 or y == 0 or x + ww >= w16 or y + hh >= h16
        if OFFPAPER and touches and area > 0.001 * w16 * h16 and np.median(dist[lab == i]) > 0.02 * w16: offp[lab == i] = 1
    m16 = m16 * (1 - cv2.dilate(offp, np.ones((5, 5), np.uint8)))
    up = lambda f: cv2.GaussianBlur(cv2.resize(np.exp(f).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC), (0, 0), max(4, 14 * sc))
    fr, fb, fY = up(field(lr, m16)), up(field(lb, m16)), up(field(lY, m16))
    # 2. backdrop mask (feathered); the detailed cast field drives the backdrop, the products/hands get one even
    #    correction (the backdrop's typical cast), then their own white balance below
    bgf = cv2.GaussianBlur(cv2.resize(cv2.erode(bgq, np.ones((3, 3), np.uint8)).astype(np.float32) / 255, (W, H)), (0, 0), max(3, 10 * sc))
    rg0, bg0 = float(np.exp(np.median(lr[m16 > 0.5]))), float(np.exp(np.median(lb[m16 > 0.5])))
    img[..., 0] /= fr * bgf + rg0 * (1 - bgf); img[..., 2] /= fb * bgf + bg0 * (1 - bgf); del fr, fb
    # 1b. product white balance: neutralise the products' own white plastic (case, pebbles); hands and parts follow the same gains
    subj = 1 - bgf; ss = enc(img); Lp = 0.2126 * ss[..., 0] + 0.7152 * ss[..., 1] + 0.0722 * ss[..., 2]; cp = ss.max(2) - ss.min(2)
    # white reference = the brightest low-colour product pixels (case, pebbles), not fabric highlights
    pool = (subj > 0.95) & (cp < 0.18)
    cand = pool & (Lp > max(0.72, float(np.percentile(Lp[pool], 85)) if pool.any() else 0.72))
    if cand.mean() > 0.002:
        lin = img[cand]; gR = float(np.clip(np.median(lin[:, 1] / np.maximum(lin[:, 0], 1e-4)), 0.85, 1.15)); gB = float(np.clip(np.median(lin[:, 1] / np.maximum(lin[:, 2], 1e-4)), 0.85, 1.15))
        img[..., 0] *= 1 + (gR - 1) * subj; img[..., 2] *= 1 + (gB - 1) * subj
        print(f"  product white balance: R x{gR:.3f}, B x{gB:.3f} (from {cand.mean():.1%} of frame)")
    del ss, Lp, cp, cand, subj
    ys = enc(fY) * 255; mean_bg = float(np.median(ys[bgf > 0.9])) if (bgf > 0.9).any() else 235
    target = np.minimum(BACK + (ys - mean_bg) * FALL, 250)
    img *= (1 + (dec(target / 255) / np.maximum(fY, 1e-4) - 1) * bgf)[..., None]
    Y = 0.2126 * img[..., 0] + 0.7152 * img[..., 1] + 0.0722 * img[..., 2]
    img += (Y[..., None] - img) * bgf[..., None]
    if offp.any():                                                        # replace off-paper areas with clean backdrop + matching grain
        of = cv2.GaussianBlur(cv2.resize(cv2.dilate(offp, np.ones((3, 3), np.uint8)).astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR), (0, 0), max(6, 40 * sc))
        of = np.clip(of * 1.5, 0, 1) * bgf
        clean = dec(np.clip(target / 255 + np.random.default_rng(1).normal(0, 0.006, (H, W)).astype(np.float32), 0, 1))
        img = img * (1 - of[..., None]) + clean[..., None] * of[..., None]; del of, clean
    del ys, target, fY
    # 3. colour clean-up
    s = enc(img); Y = 0.2126 * img[..., 0] + 0.7152 * img[..., 1] + 0.0722 * img[..., 2]
    R, G, B = s[..., 0], s[..., 1], s[..., 2]; chroma = s.max(2) - s.min(2); L = enc(Y)
    near = cv2.dilate(bgq, np.ones((max(5, int(bgq.shape[1] * 0.012)),) * 2, np.uint8))
    near = cv2.GaussianBlur(cv2.resize(((near > 0) & (bgq == 0)).astype(np.float32), (W, H)), (0, 0), max(3, 12 * sc))
    w = np.maximum.reduce([
        smooth(np.minimum(R, B) - G, 0.008, 0.04) * smooth(B - R, -0.06, -0.02) * (1 - bgf) * 0.9,      # purple/violet fringe only (pink sleeves, skin untouched)
        smooth(L, 0.62, 0.80) * (1 - smooth(chroma, 0.045, 0.09)) * 0.95 * (1 - bgf),                   # near-white plastic
        smooth(L, 0.62, 0.72) * (1 - smooth(chroma / np.maximum(s.max(2), 1e-3), 0.16, 0.24)) * smooth(R - G, -0.01, 0.01) * 0.9 * (1 - bgf),  # pale warm tints: clear tube, cream plastic (skin, sleeve, sage parts untouched)
        smooth(L, 0.78, 0.86) * smooth(B - R, 0.015, 0.05) * smooth(B - G, -0.02, 0.0) * (1 - smooth(chroma, 0.12, 0.18)) * (1 - bgf),  # cool white plastic (pale blue buttons untouched)
        smooth(L, 0.86, 0.92) * near * (1 - bgf),                                                       # very bright floor at the product bases (above skin highlights)
    ])
    img += (Y[..., None] - img) * np.clip(w, 0, 1)[..., None]; del s, R, G, B, chroma, L, w, near
    # 4. sharpen (products only)
    s = enc(img); Ls = 0.2126 * s[..., 0] + 0.7152 * s[..., 1] + 0.0722 * s[..., 2]
    d = Ls - cv2.GaussianBlur(Ls, (0, 0), max(0.8, 1.4 * sc)); d = np.sign(d) * np.maximum(np.abs(d) - 0.004, 0)
    s += (0.55 * d * (1 - 0.85 * bgf))[..., None]
    if GRADE: s = apply_cube(np.clip(s, 0, 1), load_cube(HERE / "arc_look_grade.cube"))
    out = np.clip(s * 255 + 0.5, 0, 255).astype(np.uint8)
    dst = OUT / f"{path.stem}_arc.tif"; cv2.imwrite(str(dst), out[..., ::-1])
    vis = cv2.resize(bgr, (1200, int(1200 * H / W))); m = cv2.resize(bgq, (vis.shape[1], vis.shape[0])) > 0
    vis[m] = (vis[m] * 0.4 + np.array([255, 0, 255]) * 0.6).astype(np.uint8); cv2.imwrite(str(OUT / f"{path.stem}_arc_mask.jpg"), vis)
    print(f"{path.name} -> {dst}  (backdrop {np.mean(bgq > 0):.0%} of frame)")

for f in FILES: polish(pathlib.Path(f))
