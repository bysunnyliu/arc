# /// script
# requires-python = ">=3.10"
# dependencies = ["manifold3d", "trimesh", "numpy", "networkx", "lxml", "scipy", "rhino3dm"]
# ///
"""IMU pebble case: parametric generator.

Builds the three printed parts of the wearable IMU "pebble" (base, lid, cap)
plus a placeholder IMU board, and writes them next to this script:

    pebble_base / pebble_lid / pebble_cap  .stl + .3mf   (assembled position)
    ../arc_pebble_imu.3dm                  Rhino, mm, ASSEMBLED / PRINT / REFERENCE layers

Run:  uv run pebble.py

Coordinates: mm, flat back on Z = 0, apex of the triangle toward +Y,
seam between base and lid at Z = SEAM_Z. All dimensions are placeholders
until the real IMU board and strap hardware are measured.
"""
from pathlib import Path

import numpy as np
import rhino3dm
import trimesh
from manifold3d import CrossSection, JoinType, Manifold

# ---------------------------------------------------------------- parameters
# Outline: hull of three corner circles (x, y, r). Different radii and an
# off-centre apex make the triangle asymmetric so the IMU orientation reads.
# Large radii keep every corner soft; nothing reads as a sharp point.
CORNERS = [
    (3.0, 16.0, 13.0),     # apex (+Y)
    (-10.5, -13.5, 15.5),  # base left (rounder)
    (13.0, -16.0, 13.0),   # base right
]                          # -> footprint 52 x 58 mm

HEIGHT = 16.0          # total height
SEAM_Z = 8.0           # base / lid split
BOTTOM_ROUND = 1.2     # small round on the back edge
DOME_H = 6.0           # top domes over this height, from the side wall to the centre
DOME_D = 24.0          # horizontal reach of the dome (> inradius: no flat top)

WALL = 2.0             # side wall
FLOOR = 2.0            # back thickness
ROOF = 1.6             # lid top thickness

LIP_T = 0.9            # lip on the base (inner part of the wall)
LIP_H = 2.0
CLEARANCE = 0.2        # lip-to-groove clearance

BOARD = (25.0, 20.0, 3.0)      # placeholder IMU board (x, y, z)
BOARD_CENTER = (1.0, -9.0)
POCKET_CLEAR = 0.25
POCKET_WALL = 1.0
POCKET_H = 2.0

CABLE_W = 5.0          # cable slot in the bottom (-Y) edge, closed by the lid
CABLE_H = 3.5
CABLE_X = 1.0

BOSSES = [(-6.0, 9.0), (10.0, 9.0)]   # strap-clip bosses, blind holes from the back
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
LED_D = 5.3            # LED pocket under the cap
LED_DEPTH = 1.8

PRINT_QTY = 2          # one design, printed twice (one pebble per IMU: thigh + shin)

SEGMENTS = 96
OUT = Path(__file__).resolve().parent
RHINO_FILE = OUT.parent / "arc_pebble_imu.3dm"


# ---------------------------------------------------------------- geometry
def outline(corners=CORNERS):
    return CrossSection.batch_hull(
        [CrossSection.circle(r, SEGMENTS).translate((x, y)) for x, y, r in corners])


def inset(cs, d):
    return cs if d == 0 else cs.offset(-d, JoinType.Round, circular_segments=SEGMENTS)


def prism(cs, z0, z1):
    return cs.extrude(z1 - z0).translate((0, 0, z0))


def profile():
    """(inset, z) rings from the back to the top centre of the outer body."""
    rings = []
    for t in np.linspace(0, np.pi / 2, 7):  # back edge round
        rings.append((BOTTOM_ROUND * (1 - np.sin(t)), BOTTOM_ROUND * (1 - np.cos(t))))
    z_side = HEIGHT - DOME_H
    for t in np.linspace(0, np.pi / 2, 33)[1:]:  # elliptical dome, side wall to top
        rings.append((DOME_D * (1 - np.cos(t)), z_side + DOME_H * np.sin(t)))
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

    # base: lower shell + lip + IMU pocket frame + bosses, minus cable slot and clip holes
    lip = prism(inset(base_cs, WALL - LIP_T) - inset(base_cs, WALL), SEAM_Z, SEAM_Z + LIP_H)
    bx, by, bz = BOARD
    cx, cy = BOARD_CENTER
    inner = CrossSection.square((bx + 2 * POCKET_CLEAR, by + 2 * POCKET_CLEAR), True)
    frame = prism(inner.offset(POCKET_WALL, JoinType.Miter) - inner, FLOOR, FLOOR + POCKET_H)
    frame = frame.translate((cx, cy, 0))
    bosses = Manifold.batch_boolean(
        [Manifold.cylinder(BOSS_TOP - 0.5, BOSS_R, circular_segments=48).translate((x, y, 0.5))
         for x, y in BOSSES], 0)  # 0 = union
    base = (shell ^ below) + lip + (frame ^ cavity) + (bosses ^ cavity)
    slot = Manifold.cube((CABLE_W, 12.0, CABLE_H + LIP_H + 1)).translate(
        (CABLE_X - CABLE_W / 2, -35.0, SEAM_Z - CABLE_H))
    holes = [Manifold.cylinder(BOSS_HOLE_DEPTH + 1, BOSS_HOLE_R, circular_segments=32)
             .translate((x, y, -1)) for x, y in BOSSES]
    base = base - slot
    for h in holes:
        base = base - h

    # lid: upper shell, groove for the lip, window for the cap
    groove = prism(inset(base_cs, WALL - LIP_T - CLEARANCE) - inset(base_cs, WALL + 1.0),
                   SEAM_Z - 1, SEAM_Z + LIP_H + CLEARANCE)
    cap_cs = outline(CAP_CORNERS)
    window = prism(cap_cs.offset(CAP_FIT, JoinType.Round, circular_segments=SEGMENTS),
                   CAP_BOTTOM_Z - 1, HEIGHT + 2)
    lid = (shell ^ above) - groove - window

    # cap: plug flush with the top surface + glue flange under the roof, LED pocket below
    plug = prism(cap_cs, CAP_BOTTOM_Z + 0.5, HEIGHT + 2) ^ body  # starts inside the flange
    flange = prism(cap_cs.offset(CAP_FLANGE, JoinType.Round, circular_segments=SEGMENTS),
                   CAP_BOTTOM_Z, HEIGHT) ^ cavity
    lx, ly = np.mean(np.array(CAP_CORNERS)[:, :2], axis=0)
    led = Manifold.cylinder(LED_DEPTH + 1, LED_D / 2, circular_segments=48).translate(
        (lx, ly, CAP_BOTTOM_Z - 1))
    cap = (plug + flange) - led

    board = Manifold.cube(BOARD, True).translate((cx, cy, FLOOR + bz / 2))
    for label, part in (("pocket frame", frame), ("bosses", bosses.trim_by_plane((0, 0, 1), FLOOR)),
                        ("IMU board", board), ("LED pocket", led)):
        lost = part.volume() - (part ^ cavity).volume()
        assert lost < 0.01 * part.volume(), f"{label} pokes through the wall ({lost:.1f} mm3)"
    spill = (cap_cs.offset(CAP_FIT, JoinType.Round) - body.slice(CAP_MIN_Z)).area()
    assert spill < 0.01, f"cap window runs down onto the side wall ({spill:.1f} mm2)"
    tight = (cap_cs.offset(CAP_FLANGE, JoinType.Round) - cavity.slice(CAP_BOTTOM_Z)).area()
    assert tight < 0.01, f"cap flange hits the inside wall ({tight:.1f} mm2)"
    return {"pebble_base": base, "pebble_lid": lid, "pebble_cap": cap, "imu_board": board}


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
    add(meshes["imu_board"], "imu_board (placeholder)", reference)

    # ...and its print layout to the right: base back-down, lid seam-down,
    # cap flange-down, each on Z = 0. Print the set PRINT_QTY times.
    for i, name in enumerate(("pebble_base", "pebble_lid", "pebble_cap")):
        tm = meshes[name].copy()
        tm.apply_translation((0, 0, -tm.bounds[0][2]))
        add(tm, f"{name} (print x{PRINT_QTY})", printed, dx=80.0 + 65.0 * i)
    model.Write(str(RHINO_FILE), 7)


def main():
    # 5 micron simplify removes near-tangent slivers (e.g. where the cap flange
    # meets the curved roof) that would otherwise break the STL after welding
    parts = {k: v.simplify(0.005) for k, v in build().items()}
    meshes = {k: to_trimesh(v) for k, v in parts.items()}
    for name in ("pebble_base", "pebble_lid", "pebble_cap"):
        tm = meshes[name]
        tm.export(OUT / f"{name}.stl")
        tm.export(OUT / f"{name}.3mf")
        lo, hi = tm.bounds
        print(f"{name:12s} {hi[0]-lo[0]:5.1f} x {hi[1]-lo[1]:5.1f} x {hi[2]-lo[2]:5.1f} mm  "
              f"z {lo[2]:4.1f}..{hi[2]:4.1f}  watertight={tm.is_watertight}  "
              f"vol={tm.volume/1000:.2f} cm3  genus={parts[name].genus()}")
    write_rhino(meshes)
    print("wrote", RHINO_FILE.name)


if __name__ == "__main__":
    main()
