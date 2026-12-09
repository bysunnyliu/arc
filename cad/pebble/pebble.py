# /// script
# requires-python = ">=3.10"
# dependencies = ["manifold3d", "trimesh", "numpy", "networkx", "lxml", "scipy", "rhino3dm", "svgelements"]
# ///
"""IMU pebble case: parametric generator.

Builds the three printed parts of the wearable IMU "pebble" (base, lid, cap)
around a Seeed XIAO MG24 Sense (Bluetooth + IMU) and a small LiPo, and writes
them next to this script:

    pebble_base / pebble_lid / pebble_cap  .stl + .3mf   (assembled position)
    pebble_lid_solid                       .stl + .3mf   the lid with no light window (no cap needed),
                                                         arc logo debossed in its bottom-right corner
    ../arc_pebble_imu.3dm                  Rhino, mm, ASSEMBLED / PRINT / REFERENCE layers

Run:  uv run pebble.py

Coordinates: mm, flat back on Z = 0, apex of the triangle toward +Y,
seam between base and lid at Z = SEAM_Z. Values marked MEASURE are typical
figures until the real board, battery and strap clips are checked.
"""
from pathlib import Path

import numpy as np
import rhino3dm
import trimesh
from manifold3d import CrossSection, FillRule, JoinType, Manifold

# ---------------------------------------------------------------- parameters
# Outline: hull of three corner circles (x, y, r). Different radii and an
# off-centre apex make the triangle asymmetric so the IMU orientation reads.
# Large radii keep every corner soft; nothing reads as a sharp point.
CORNERS = [
    (3.0, 16.0, 13.0),     # apex (+Y)
    (-10.5, -13.5, 15.5),  # base left (rounder)
    (13.0, -16.0, 13.0),   # base right
]
# Blend of that rounded triangle with a circle of the same area, measured
# radially from its centre: 0 = the hull above, 1 = a circle. In between the
# straight sides bow out and the corners pull in, so it reads as a soft
# triangle with no flat sides. -> footprint 54 x 56 mm at 0.45
ROUNDNESS = 0.45

HEIGHT = 16.0          # total height
SEAM_Z = 8.0           # base / lid split
BOTTOM_ROUND = 2.0     # round on the back edge
SHOULDER_Z = 10.5      # the side wall starts to curve in here (above the lip groove)
SHOULDER_R = 4.0       # radius of the curve from the side wall into the top
SHOULDER_A = 75.0      # degrees the shoulder turns before the gentle dome takes over

WALL = 2.0             # side wall
FLOOR = 2.0            # back thickness
ROOF = 1.6             # lid top thickness

LIP_T = 0.9            # lip on the base (inner part of the wall)
LIP_H = 2.0
CLEARANCE = 0.2        # lip-to-groove clearance

# Seeed Studio XIAO MG24 Sense (Bluetooth + on-board 6-axis IMU), the board
# firmware/pebble_mg24 runs on. 21 x 17.8 mm from the Seeed wiki; thickness,
# USB-C overhang and part heights are typical XIAO values: MEASURE.
BOARD = (17.8, 21.0, 1.2)      # PCB (x, y, z), USB-C end toward -Y
BOARD_X = 1.0                  # board centre in x
BOARD_LIFT = 1.0               # ledge under the PCB: room for the battery wires on its back pads
BOARD_PARTS = (15.0, 13.0, 1.8)  # parts on top (module, IMU), reference only
USB = (8.94, 3.26)             # USB-C receptacle (w, h), on top of the PCB
USB_OVERHANG = 1.2             # receptacle sticks out past the PCB edge: MEASURE
USB_FIT = 0.35                 # port clearance around the receptacle
USB_RECESS = 0.6               # receptacle face this far behind the outside, so any cable reaches
RELIEF_WALL = 0.8              # wall left behind the PCB corners where they reach into it
POCKET_CLEAR = 0.15            # PCB in its frame: snug, so the IMU can't rattle
POCKET_WALL = 1.0
POCKET_LIP = 0.5               # frame stands this far above the PCB
WIRE_GAP = 6.0                 # notch at the far end of the frame for the battery wires

# LiPo cell for the XIAO's built-in charger (BAT pads on the back), lying on
# the floor above the board. 402025 = 4 x 20 x 25 mm, about 150 mAh: MEASURE yours.
BATTERY = (25.0, 20.0, 4.0)    # (x, y, z)
BATTERY_CLEAR = 0.5
BATTERY_MARGIN = 0.4           # at least this much room to the curved wall: cells vary in size
BATTERY_FENCE = 1.5            # height of the locating fence around it

BOSSES = [(-15.5, -12.0), (17.5, -12.0)]   # strap-clip bosses, blind holes from the back
BOSS_R = 3.0
BOSS_TOP = 6.0
BOSS_HOLE_R = 1.25
BOSS_HOLE_DEPTH = 4.0

# Light window: a small rounded triangle echoing the outline, on the top
# surface at the apex only. The side wall stays plain white.
CAP_CORNERS = [(3.2, 19.3, 3.4), (-4.2, 7.6, 3.4), (9.9, 6.8, 3.4)]  # pushed into the apex
CAP_FIT = 0.15         # window clearance around the cap
CAP_FLANGE = 1.0       # glue flange under the roof
CAP_BOTTOM_Z = 11.0
CAP_MIN_Z = 12.5       # the window must stay on the dome, above this height (side wall stays white)
LED_D = 3.2            # pocket under the cap for a 3 mm LED (a 5 mm one would hit the battery)
LED_DEPTH = 1.8

# arc wordmark (../../brand/arc_logo.svg) debossed into the solid lid, in the
# bottom-right corner of the triangle, following the bottom edge. On the flat
# top, so it prints cleanly with the lid seam-down (strokes ~1 mm at 18 mm wide).
LOGO_SVG = Path(__file__).resolve().parents[2] / "brand" / "arc_logo.svg"
LOGO_W = 18.0          # wordmark width
LOGO_AT = (6.5, -10.5)  # centre on the top
LOGO_TURN = -6.0       # degrees, parallel to the bottom edge
LOGO_DEPTH = 0.6       # 3 layers at 0.2 mm; leaves 1.0 mm of the 1.6 mm roof

PRINT_QTY = 2          # one design, printed twice (one pebble per IMU: thigh + shin)
PLATE_GAP = 10.0       # space between parts on a print plate
BED = 220.0            # smallest bed the plates must fit (with a 10 mm margin)

SEGMENTS = 96
OUT = Path(__file__).resolve().parent
RHINO_FILE = OUT.parent / "arc_pebble_imu.3dm"
PRINT = OUT / "print"


# ---------------------------------------------------------------- geometry
def outline(corners=CORNERS, roundness=ROUNDNESS):
    hull = CrossSection.batch_hull(
        [CrossSection.circle(r, SEGMENTS).translate((x, y)) for x, y, r in corners])
    if roundness == 0:
        return hull
    p = np.array(hull.to_polygons()[0])
    q = np.roll(p, -1, axis=0)
    cross = p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]
    area = cross.sum() / 2
    centre = ((p + q) * cross[:, None]).sum(axis=0) / (6 * area)
    # resample evenly along the perimeter: the hull's straight sides are single
    # edges, and interpolating radius across one would sag it inward
    seg = np.hypot(*(q - p).T)
    s = np.concatenate(([0], np.cumsum(seg)))
    u = np.linspace(0, s[-1], 8 * SEGMENTS, endpoint=False)
    closed = np.vstack((p, p[:1]))
    v = np.column_stack([np.interp(u, s, closed[:, i]) for i in (0, 1)]) - centre
    ang, rad = np.arctan2(v[:, 1], v[:, 0]), np.hypot(v[:, 0], v[:, 1])
    t = np.linspace(-np.pi, np.pi, 4 * SEGMENTS, endpoint=False)
    r_hull = np.interp(t, ang, rad, period=2 * np.pi)
    r_circle = np.sqrt(abs(area) / np.pi)
    r = r_circle + (1 - roundness) * (r_hull - r_circle)
    return CrossSection([np.column_stack((r * np.cos(t), r * np.sin(t))) + centre])


def logo():
    """arc wordmark as a CrossSection: LOGO_W wide, centred on LOGO_AT, turned LOGO_TURN."""
    from svgelements import SVG, Close, Move, Path as SvgPath
    polys, ring = [], []
    for el in SVG.parse(str(LOGO_SVG)).elements():
        if not isinstance(el, SvgPath):
            continue
        for seg in el.segments():
            if isinstance(seg, Move):
                if len(ring) > 2:
                    polys.append(ring)
                ring = [seg.end]
            elif isinstance(seg, Close):
                continue
            else:
                n = 1 if seg.__class__.__name__ == "Line" else 24
                ring += [seg.point(t) for t in np.linspace(0, 1, n + 1)[1:]]
    if len(ring) > 2:
        polys.append(ring)
    polys = [np.array([(p.x, -p.y) for p in r]) for r in polys]   # SVG y points down
    lo = np.min([r.min(0) for r in polys], 0)
    hi = np.max([r.max(0) for r in polys], 0)
    k = LOGO_W / (hi - lo)[0]
    cs = CrossSection([(r - (lo + hi) / 2) * k for r in polys], FillRule.EvenOdd)
    return cs.rotate(LOGO_TURN).translate(LOGO_AT)


def inset(cs, d):
    return cs if d == 0 else cs.offset(-d, JoinType.Round, circular_segments=SEGMENTS)


def prism(cs, z0, z1):
    return cs.extrude(z1 - z0).translate((0, 0, z0))


def profile():
    """(inset, z) rings from the back to the top centre of the outer body."""
    rings = []
    for t in np.linspace(0, np.pi / 2, 7):  # back edge round
        rings.append((BOTTOM_ROUND * (1 - np.sin(t)), BOTTOM_ROUND * (1 - np.cos(t))))
    # shoulder: circular arc out of the vertical side wall...
    a = np.radians(SHOULDER_A)
    for t in np.linspace(0, a, 17)[1:]:
        rings.append((SHOULDER_R * (1 - np.cos(t)), SHOULDER_Z + SHOULDER_R * np.sin(t)))
    # ...then a parabolic dome, tangent to it, level at the top centre
    d0, z0 = rings[-1]
    reach = 2 * (HEIGHT - z0) * np.tan(a)
    for s in np.linspace(0, 1, 17)[1:]:
        rings.append((d0 + reach * s, HEIGHT - (HEIGHT - z0) * (1 - s) ** 2))
    return rings


def lofted(rings):
    """Convex outline at every ring height -> convex hull solid."""
    base = outline()
    pts = []
    for d, z in rings:
        for poly in inset(base, d).to_polygons():
            pts.extend((x, y, z) for x, y in poly)
    return Manifold.hull_points(np.array(pts))


def build():
    rings = profile()
    body = lofted(rings)
    cavity = lofted([(WALL, FLOOR)] +
                    [(d + WALL, z - ROOF) for d, z in rings if z - ROOF >= FLOOR])
    shell = body - cavity

    base_cs = outline()
    big = 200.0
    below = Manifold.cube((big, big, SEAM_Z)).translate((-big / 2, -big / 2, 0))
    above = Manifold.cube((big, big, big)).translate((-big / 2, -big / 2, SEAM_Z))

    # XIAO: USB-C end toward the bottom (-Y) wall, receptacle face USB_RECESS
    # behind the outside. The PCB corners then reach into the curved wall, so
    # the wall gets a shallow relief for them on the inside, open to the top.
    bx, by, bz = BOARD
    uw, uh = USB
    z_pcb = FLOOR + BOARD_LIFT
    z_usb = z_pcb + bz + uh / 2               # receptacle centre height
    outside = body.slice(z_usb)
    y_out = max(y for poly in outside.to_polygons() for x, y in poly
                if abs(x - BOARD_X) <= uw / 2 and y < 0)
    y_usb = y_out + USB_RECESS                # receptacle face
    y_pcb = y_usb + USB_OVERHANG              # PCB edge at the USB end
    cy = y_pcb + by / 2
    pcb_cs = CrossSection.square((bx + 2 * POCKET_CLEAR, by + 2 * POCKET_CLEAR), True)
    thin = (pcb_cs.offset(RELIEF_WALL, JoinType.Miter).translate((BOARD_X, cy))
            - body.slice(z_pcb)).area()
    assert thin < 0.01, f"PCB corners leave less than {RELIEF_WALL} mm of wall ({thin:.1f} mm2)"
    # the relief runs up through the lip so the board drops straight in from above
    relief = prism(pcb_cs.offset(0.1, JoinType.Miter), z_pcb - 0.3,
                   SEAM_Z + LIP_H + 0.5).translate((BOARD_X, cy, 0))
    recess = USB_RECESS

    # base: lower shell + lip + XIAO pocket + battery fence + bosses, minus USB port and clip holes
    lip = prism(inset(base_cs, WALL - LIP_T) - inset(base_cs, WALL), SEAM_Z, SEAM_Z + LIP_H)
    frame = prism(pcb_cs.offset(POCKET_WALL, JoinType.Miter) - pcb_cs,
                  FLOOR, z_pcb + bz + POCKET_LIP)
    ledge = prism(pcb_cs - inset(pcb_cs, 1.0 + POCKET_CLEAR), FLOOR, z_pcb)
    pocket = (frame + ledge).translate((BOARD_X, cy, 0))
    y_far = cy + by / 2 + POCKET_CLEAR       # frame end toward the battery
    usb_end = Manifold.cube((bx + 4, 6, 10)).translate((BOARD_X - bx / 2 - 2, y_pcb - 6 + 0.5, 0))
    wires = Manifold.cube((WIRE_GAP, POCKET_WALL + 3, 10)).translate(   # through frame and ledge
        (BOARD_X - WIRE_GAP / 2, y_far - 2, 0))
    pocket = pocket - usb_end - wires

    batx, baty, batz = BATTERY
    bat_cs = CrossSection.square((batx, baty), True)
    floor_cs = cavity.slice(FLOOR + 0.1)
    yb = y_far + POCKET_WALL + 0.3 + BATTERY_CLEAR + baty / 2
    best = max(np.arange(-8, 8.01, 0.25),
               key=lambda x: -(bat_cs.offset(BATTERY_CLEAR + 0.3, JoinType.Miter)
                               .translate((x, yb)) - floor_cs).area() - abs(x) * 1e-3)
    battery = Manifold.cube(BATTERY, True).translate((best, yb, FLOOR + batz / 2))
    squeeze = (bat_cs.offset(BATTERY_MARGIN, JoinType.Round).translate((best, yb)) - floor_cs).area()
    assert squeeze < 0.01, f"battery closer than {BATTERY_MARGIN} mm to the wall ({squeeze:.1f} mm2)"
    hold = bat_cs.offset(BATTERY_CLEAR, JoinType.Miter)
    fence = prism(hold.offset(1.0, JoinType.Miter) - hold, FLOOR, FLOOR + BATTERY_FENCE)
    fence = fence.translate((best, yb, 0))

    bosses = Manifold.batch_boolean(
        [Manifold.cylinder(BOSS_TOP - 0.5, BOSS_R, circular_segments=48).translate((x, y, 0.5))
         for x, y in BOSSES], 0)  # 0 = union
    # clip inside parts a little into the wall rather than flush with it: a part that
    # just touches the wall along a line leaves a non-manifold edge in the STL
    into_wall = prism(inset(base_cs, WALL - 0.3), FLOOR - 0.1, SEAM_Z)
    base = (shell ^ below) + lip + (pocket ^ into_wall) + (fence ^ into_wall) + (bosses ^ cavity)
    port = Manifold.batch_hull(
        [Manifold.cylinder(30, uh / 2 + USB_FIT, circular_segments=48)
         .rotate((-90, 0, 0)).translate((BOARD_X + s * (uw - uh) / 2, -45, z_usb)) for s in (-1, 1)])
    port = port + Manifold.cube((uw + 2 * USB_FIT, 30, SEAM_Z + LIP_H + 1 - z_usb)).translate(
        (BOARD_X - uw / 2 - USB_FIT, -45, z_usb))   # open up to the seam: the board drops in, the lid closes it
    port = port ^ Manifold.cube((60, 45 + y_pcb + 0.5, 30)).translate((-30, -45, 0))
    holes = [Manifold.cylinder(BOSS_HOLE_DEPTH + 1, BOSS_HOLE_R, circular_segments=32)
             .translate((x, y, -1)) for x, y in BOSSES]
    base = base - port - relief
    for h in holes:
        base = base - h

    # lid: upper shell, groove for the lip, window for the cap
    groove = prism(inset(base_cs, WALL - LIP_T - CLEARANCE) - inset(base_cs, WALL + 1.0),
                   SEAM_Z - 1, SEAM_Z + LIP_H + CLEARANCE)
    cap_cs = outline(CAP_CORNERS)
    window = prism(cap_cs.offset(CAP_FIT, JoinType.Round, circular_segments=SEGMENTS),
                   CAP_BOTTOM_Z - 1, HEIGHT + 2)
    lid = (shell ^ above) - groove - window
    # same lid, top left closed: no window, no cap, no LED showing; the arc logo debossed instead.
    # The deboss follows the dome: the logo prism minus the outer body dropped LOGO_DEPTH.
    mark = logo()
    deboss = prism(mark, SEAM_Z, HEIGHT + 2) - body.translate((0, 0, -LOGO_DEPTH))
    lid_solid = (shell ^ above) - groove - deboss

    # cap: plug flush with the top surface + glue flange under the roof, LED pocket below
    plug = prism(cap_cs, CAP_BOTTOM_Z + 0.5, HEIGHT + 2) ^ body  # starts inside the flange
    flange = prism(cap_cs.offset(CAP_FLANGE, JoinType.Round, circular_segments=SEGMENTS),
                   CAP_BOTTOM_Z, HEIGHT) ^ cavity
    lx, ly = np.mean(np.array(CAP_CORNERS)[:, :2], axis=0)
    led = Manifold.cylinder(LED_DEPTH + 1, LED_D / 2, circular_segments=48).translate(
        (lx, ly, CAP_BOTTOM_Z - 1))
    cap = (plug + flange) - led

    pcb = Manifold.cube(BOARD, True).translate((BOARD_X, cy, z_pcb + bz / 2))
    px, py, pz = BOARD_PARTS
    parts = Manifold.cube(BOARD_PARTS, True).translate((BOARD_X, cy + 2.0, z_pcb + bz + pz / 2))
    usb = Manifold.batch_hull(    # receptacle shell is an obround, like the port
        [Manifold.cylinder(7.35, uh / 2, circular_segments=48).rotate((-90, 0, 0))
         .translate((BOARD_X + s * (uw - uh) / 2, y_usb, z_usb)) for s in (-1, 1)])
    xiao = pcb + parts + usb
    for label, part in (("bosses", bosses.trim_by_plane((0, 0, 1), FLOOR)),
                        ("XIAO parts", parts), ("battery", battery), ("LED pocket", led)):
        lost = part.volume() - (part ^ cavity).volume()
        assert lost < 0.01 * part.volume(), f"{label} pokes through the wall ({lost:.1f} mm3)"
    for a, b, label in ((base, xiao, "base / XIAO"), (base, battery, "base / battery"),
                        (xiao, battery, "XIAO / battery"), (bosses, battery, "boss / battery"),
                        (bosses, pocket, "boss / XIAO pocket")):
        clash = (a ^ b).volume()
        assert clash < 0.01, f"{label} overlap {clash:.2f} mm3 at {(a ^ b).bounding_box()}"
    for dz in np.arange(0.25, SEAM_Z + LIP_H, 0.25):
        stuck = (xiao.translate((0, 0, dz)) ^ base).volume()
        assert stuck < 0.01, f"XIAO can't drop into its pocket: hits the base {dz:.2f} mm up ({stuck:.2f} mm3)"
    print(f"XIAO centre ({BOARD_X:.1f}, {cy:.1f}), USB-C {recess:.2f} mm behind the outside, "
          f"battery centre ({best:.2f}, {yb:.1f})")
    spill = (cap_cs.offset(CAP_FIT, JoinType.Round) - body.slice(CAP_MIN_Z)).area()
    assert spill < 0.01, f"cap window runs down onto the side wall ({spill:.1f} mm2)"
    tight = (cap_cs.offset(CAP_FLANGE, JoinType.Round) - cavity.slice(CAP_BOTTOM_Z)).area()
    assert tight < 0.01, f"cap flange hits the inside wall ({tight:.1f} mm2)"
    on_top = (mark - body.slice(HEIGHT - 0.5)).area()
    assert on_top < 0.01, f"logo runs off the flat top ({on_top:.1f} mm2)"
    through = (deboss ^ cavity).volume()
    assert through < 0.01, f"logo deboss breaks into the cavity ({through:.2f} mm3)"
    print(f"arc logo {LOGO_W:.0f} x {mark.bounds()[3] - mark.bounds()[1]:.1f} mm footprint, "
          f"{LOGO_DEPTH} mm deep, {ROOF - LOGO_DEPTH:.1f} mm roof left under it")
    return {"pebble_base": base, "pebble_lid": lid, "pebble_cap": cap, "pebble_lid_solid": lid_solid,
            "xiao_mg24": xiao, "battery": battery}


# ---------------------------------------------------------------- export
def to_trimesh(m):
    # Manifold splits verts along the seams between boolean inputs and lists
    # which ones belong together in merge_from/merge_to; weld them back.
    mesh = m.to_mesh()
    tris = np.asarray(mesh.tri_verts).copy()
    remap = np.arange(len(mesh.vert_properties))
    remap[np.asarray(mesh.merge_from_vert, dtype=int)] = np.asarray(mesh.merge_to_vert, dtype=int)
    tm = trimesh.Trimesh(np.asarray(mesh.vert_properties)[:, :3], remap[tris], process=False)
    # Then weld by position and drop the zero-area slivers that leaves, so the
    # mesh stays watertight when a slicer or Rhino re-welds the STL.
    tm.merge_vertices()
    tm.update_faces(tm.nondegenerate_faces())
    tm.update_faces(tm.unique_faces())
    tm.remove_unreferenced_vertices()
    return tm


def to_rhino(tm, dx=0.0, dy=0.0):
    rm = rhino3dm.Mesh()
    for x, y, z in tm.vertices:
        rm.Vertices.Add(float(x + dx), float(y + dy), float(z))
    for a, b, c in tm.faces:
        rm.Faces.AddFace(int(a), int(b), int(c))
    rm.Normals.ComputeNormals()
    rm.Compact()
    return rm


def write_rhino(meshes):
    model = rhino3dm.File3dm()
    model.Settings.ModelUnitSystem = rhino3dm.UnitSystem.Millimeters

    def layer(name, rgb):
        lay = rhino3dm.Layer()
        lay.Name = name
        lay.Color = (*rgb, 255)
        return model.Layers.Add(lay)

    assembled = layer("ASSEMBLED", (60, 60, 60))
    printed = layer("PRINT", (47, 165, 138))
    reference = layer("REFERENCE - do not print", (178, 184, 190))

    def add(tm, name, idx, dx=0.0, dy=0.0):
        attr = rhino3dm.ObjectAttributes()
        attr.LayerIndex = idx
        attr.Name = name
        model.Objects.AddMesh(to_rhino(tm, dx, dy), attr)

    # one design: the assembly at the origin...
    for name in ("pebble_base", "pebble_lid", "pebble_cap"):
        add(meshes[name], name, assembled)
    add(meshes["xiao_mg24"], "Seeed XIAO MG24 Sense (reference)", reference)
    add(meshes["battery"], "LiPo 402025 (reference, MEASURE)", reference)

    # ...and its print layout to the right: base back-down, lid seam-down,
    # cap flange-down, each on Z = 0. Print the set PRINT_QTY times.
    for i, name in enumerate(("pebble_base", "pebble_lid", "pebble_cap")):
        tm = meshes[name].copy()
        tm.apply_translation((0, 0, -tm.bounds[0][2]))
        add(tm, f"{name} (print x{PRINT_QTY})", printed, dx=80.0 + 65.0 * i)
    tm = meshes["pebble_lid_solid"].copy()
    tm.apply_translation((0, 0, -tm.bounds[0][2]))
    add(tm, f"pebble_lid_solid (no light window: print x{PRINT_QTY} in place of lid + cap)", printed, dx=80.0, dy=-75.0)
    model.Write(str(RHINO_FILE), 7)


def write_plates(meshes):
    """Ready-to-slice plates in print/: every part already in print orientation
    (base back-down, lid seam-down, cap flange-down), on Z = 0, centred on the bed,
    PRINT_QTY of each. White parts on one plate, the translucent caps on another,
    and every part together on pebble_plate_all (separate objects, so the slicer
    can give the caps their own filament). pebble_plate_solid: bases + lids with no
    light window, no caps."""
    PRINT.mkdir(exist_ok=True)
    flat = {}
    for name in ("pebble_base", "pebble_lid", "pebble_cap", "pebble_lid_solid"):
        tm = meshes[name].copy()
        lo, hi = tm.bounds
        tm.apply_translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))
        flat[name] = tm
        tm.export(PRINT / f"{name}_print.stl")
        tm.export(PRINT / f"{name}_print.3mf")
    plates = {
        "pebble_plate_white": [(n, i) for n in ("pebble_base", "pebble_lid") for i in range(PRINT_QTY)],
        "pebble_plate_cap": [("pebble_cap", i) for i in range(PRINT_QTY)],
        "pebble_plate_all": [(n, i) for n in ("pebble_base", "pebble_lid", "pebble_cap")
                             for i in range(PRINT_QTY)],
        "pebble_plate_solid": [(n, i) for n in ("pebble_base", "pebble_lid_solid") for i in range(PRINT_QTY)],
    }
    for plate, items in plates.items():
        # grid of PRINT_QTY columns; column pitch from the widest part, each row as tall
        # as its tallest part, so differently sized parts can share a plate
        cols = PRINT_QTY
        rows = [items[k:k + cols] for k in range(0, len(items), cols)]
        pitch = max(flat[n].extents[0] for n, _ in items) + PLATE_GAP
        heights = [max(flat[n].extents[1] for n, _ in row) for row in rows]
        total = sum(heights) + PLATE_GAP * (len(rows) - 1)
        centres = [total / 2 - sum(heights[:r]) - PLATE_GAP * r - heights[r] / 2
                   for r in range(len(rows))]
        scene, placed = trimesh.Scene(), []
        for k, (name, i) in enumerate(items):
            tm = flat[name].copy()
            r, c = divmod(k, cols)
            tm.apply_translation(((c - (cols - 1) / 2) * pitch, centres[r], 0))
            scene.add_geometry(tm, node_name=f"{name}_{i + 1}", geom_name=f"{name}_{i + 1}")
            placed.append(tm)
        lo = np.min([m.bounds[0] for m in placed], axis=0)
        hi = np.max([m.bounds[1] for m in placed], axis=0)
        assert hi[0] - lo[0] <= BED - 20 and hi[1] - lo[1] <= BED - 20, f"{plate} does not fit the bed"
        for a in range(len(placed)):
            for b in range(a + 1, len(placed)):
                gap = np.maximum(placed[a].bounds[0] - placed[b].bounds[1],
                                 placed[b].bounds[0] - placed[a].bounds[1]).max()
                assert gap >= PLATE_GAP - 0.01, f"{plate}: parts {a} and {b} too close"
        scene.export(PRINT / f"{plate}.3mf")
        print(f"{plate:20s} {len(items)} parts, {hi[0]-lo[0]:5.1f} x {hi[1]-lo[1]:5.1f} mm, "
              f"all on z=0: {all(abs(m.bounds[0][2]) < 1e-6 for m in placed)}")


def main():
    # 5 micron simplify removes near-tangent slivers (e.g. where the cap flange
    # meets the curved roof) that would otherwise break the STL after welding
    parts = {k: v.simplify(0.005) for k, v in build().items()}
    meshes = {k: to_trimesh(v) for k, v in parts.items()}
    for name in ("xiao_mg24", "battery"):   # reference parts, for the renders
        meshes[name].export(OUT / f"ref_{name}.stl")
    for name in ("pebble_base", "pebble_lid", "pebble_cap", "pebble_lid_solid"):
        tm = meshes[name]
        tm.export(OUT / f"{name}.stl")
        tm.export(OUT / f"{name}.3mf")
        lo, hi = tm.bounds
        print(f"{name:12s} {hi[0]-lo[0]:5.1f} x {hi[1]-lo[1]:5.1f} x {hi[2]-lo[2]:5.1f} mm  "
              f"z {lo[2]:4.1f}..{hi[2]:4.1f}  watertight={tm.is_watertight}  "
              f"vol={tm.volume/1000:.2f} cm3  genus={parts[name].genus()}")
    write_rhino(meshes)
    print("wrote", RHINO_FILE.name)
    write_plates(meshes)


if __name__ == "__main__":
    main()
