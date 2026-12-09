"""Inflatable knee cushion for the sleeve_cushion render (used by pebble_scene.py).

A short white bladder attached under the knee sleeve that lifts the knee of
someone lying down: triangular from the side, peak under the back of the knee.
Its top is shaped to the underside of the sleeve (cut by the sleeve's outer
surface), so the knee sits in it with no gap and the bladder cradles the knee
from below. Rounded and a little puffy like an inflated bladder, with a welded
seam around each triangular side and a thin clear air tube leaving the outer
side toward the (unseen) pump.

Base on the floor (Z = 0), peak on the X = 0 line, long axis along X (thigh
toward -X), width along Y. Units: mm.
"""
import math

import bpy
from mathutils import Vector

HALF_LEN = 80.0      # half the base length (peak to the end of each slope)
WIDTH = 170.0        # across the leg (the sleeve is ~130 mm across at the knee), so it cradles the sides
ROUND = 30.0         # corner rounding of the inflated shape
END_LEAN = 14.0      # end walls lean in toward the top, so it reads as a puffy wedge, not a box
RISE = 16.0          # how far the uncut top rises above the sleeve's underside before the sleeve cuts it
PUFF = 9.0           # each triangular side balloons out this far at its middle (air pressure)
SEAM_IN = 13.0       # welded seam, in from the edge of each triangular side: the panel inside it puffs
TUBE_R = 3.0         # air tube, 6 mm OD
PORT = (6.0, 12.0)   # tube fitting on the cushion: radius, length


def profile(height, end_h):
    """Side profile in XZ, counter-clockwise: base, blunt end, peak, blunt end."""
    return [(-HALF_LEN, 0), (HALF_LEN, 0), (HALF_LEN - END_LEAN, end_h), (0, height),
            (-HALF_LEN + END_LEAN, end_h)]


def _wedge(name, prof):
    n = len(prof)
    verts = [(x, y, z) for y in (-WIDTH / 2, WIDTH / 2) for x, z in prof]
    faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def _inset_profile(prof, d, round=0.3):
    """The side profile (XZ) offset inward by d, corners tripled so the NURBS seam rounds them softly.
    round: how far along each side the rounding starts (0.3 = a soft, pillowy outline)."""
    tri = [Vector(p) for p in prof]
    k = len(tri)
    lines = []
    for i in range(k):
        a, b = tri[i], tri[(i + 1) % k]
        e = (b - a).normalized()
        n = Vector((-e.y, e.x))            # inward for a counter-clockwise triangle
        lines.append((a + n * d, e))
    corners = []
    for i in range(k):
        (p1, e1), (p2, e2) = lines[i - 1], lines[i]
        t = ((p2 - p1).x * e2.y - (p2 - p1).y * e2.x) / (e1.x * e2.y - e1.y * e2.x)
        corners.append(p1 + e1 * t)
    pts = []
    for i in range(k):
        c, prev, nxt = corners[i], corners[i - 1], corners[(i + 1) % k]
        pts += [c + (prev - c) * round, c, c + (nxt - c) * round]
    return [(p.x, p.y) for p in pts]


def _puff_sides(obj, prof):
    """Bake the bevel, subsurf and remesh, then balloon each flat triangular side outward like an inflated
    panel. The bulge is a membrane under pressure (a discrete Poisson solve over the panel's
    mesh): zero along the welded seam, rising smoothly to PUFF, with no ridges or corners."""
    import numpy as np
    deps = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
    obj.modifiers.clear()
    obj.data = mesh
    seam = [Vector((x, z)) for x, z in _inset_profile(prof, SEAM_IN)]
    edges = list(zip(seam, seam[1:] + seam[:1]))

    def inside(x, z):
        hit = False
        for a, b in edges:
            if (a.y > z) != (b.y > z) and x < a.x + (z - a.y) * (b.x - a.x) / (b.y - a.y):
                hit = not hit
        return hit

    # pressure dome solved on an even 2D grid over the side, then sampled at each panel vertex
    step = 1.5
    xs = np.arange(min(p.x for p in seam) - 3, max(p.x for p in seam) + 3, step)
    zs = np.arange(min(p.y for p in seam) - 3, max(p.y for p in seam) + 3, step)
    mask = np.array([[inside(x, z) for x in xs] for z in zs])
    g = np.zeros(mask.shape)
    for _ in range(6000):   # Jacobi on the Poisson equation: membrane under even pressure
        nb = (np.roll(g, 1, 0) + np.roll(g, -1, 0) + np.roll(g, 1, 1) + np.roll(g, -1, 1)) / 4
        g = np.where(mask, nb + 1.0, 0.0)
    g *= PUFF / g.max()

    def dome(x, z):   # bilinear sample of the grid
        fx, fz = (x - xs[0]) / step, (z - zs[0]) / step
        i, j = int(np.clip(fz, 0, len(zs) - 2)), int(np.clip(fx, 0, len(xs) - 2))
        u, w = np.clip(fx - j, 0, 1), np.clip(fz - i, 0, 1)
        return (g[i, j] * (1 - u) * (1 - w) + g[i, j + 1] * u * (1 - w)
                + g[i + 1, j] * (1 - u) * w + g[i + 1, j + 1] * u * w)

    co = np.array([v.co for v in mesh.vertices])
    # every point of the side inside the seam, including the start of the edge roll, so the dome
    # rises from the seam itself (only the sides project inside the seam outline)
    d = np.array([dome(x, z) if abs(y) > WIDTH / 4 and inside(x, z) else 0.0 for x, y, z in co])
    co[:, 1] += np.sign(co[:, 1]) * d
    mesh.vertices.foreach_set("co", co.ravel())
    mesh.update()


def surface_y(obj, x, z, side):
    """Y of the cushion's side surface at (x, z), on the -Y (side < 0) or +Y side."""
    import numpy as np
    co = np.array([v.co for v in obj.data.vertices])
    co = co[np.sign(co[:, 1]) == side]
    near = co[np.argsort((co[:, 0] - x) ** 2 + (co[:, 2] - z) ** 2)[:6]]
    return near[np.argmax(np.abs(near[:, 1])), 1]


def make_cushion(material, seam_material, height, end_h, carve=None):
    """height / end_h: peak and end heights of the uncut wedge. carve: solid that cuts the top (the sleeve)."""
    prof = profile(height, end_h)
    obj = _wedge("knee_cushion", prof)
    bev = obj.modifiers.new("inflated_edges", "BEVEL")
    bev.width = ROUND
    bev.segments = 10
    bev.limit_method = "NONE"
    bev.profile = 0.68           # a little fuller than round: reads as air pressure
    sub = obj.modifiers.new("soft", "SUBSURF")
    sub.levels = sub.render_levels = 3
    obj.data.materials.append(material)
    for p in obj.data.polygons:
        p.use_smooth = True
    rem = obj.modifiers.new("even", "REMESH")   # an even 1 mm mesh, so the puffed panels curve smoothly
    rem.mode = "VOXEL"
    rem.voxel_size = 1.0
    rem.use_smooth_shade = True
    _puff_sides(obj, prof)
    if carve is not None:
        cut = obj.modifiers.new("knee_seat", "BOOLEAN")
        cut.operation = "DIFFERENCE"
        cut.solver = "EXACT"
        cut.object = carve

    # welded seam: a thin bead round each triangular side, sitting on the surface where the panel puffs from
    outline = _inset_profile(prof, SEAM_IN)
    seams = []
    for side in (-1, 1):
        curve = bpy.data.curves.new(f"seam_{'outer' if side < 0 else 'inner'}", "CURVE")
        curve.dimensions = "3D"
        curve.bevel_depth = 0.8   # a fine welded bead, not a ridge
        curve.bevel_resolution = 3
        curve.resolution_u = 24
        spl = curve.splines.new("NURBS")
        spl.points.add(len(outline) - 1)
        for p, (x, z) in zip(spl.points, outline):
            p.co = (x, surface_y(obj, x, z, side) - side * 0.3, z, 1)
        spl.use_cyclic_u = True
        spl.order_u = 3
        c = bpy.data.objects.new(curve.name, curve)
        bpy.context.collection.objects.link(c)
        c.data.materials.append(seam_material)
        seams.append(c)
    return obj, seams


def make_tube(tube_material, port_material, cushion=None):
    """Air tube from a fitting low on the outer (-Y) side near the shin end, running off toward the camera."""
    start = Vector((42.0, -WIDTH / 2 + 2, 24.0))
    if cushion is not None:   # on the puffed side surface
        start.y = surface_y(cushion, start.x, start.z, -1) + 2.0
    bpy.ops.mesh.primitive_cylinder_add(radius=PORT[0], depth=PORT[1], vertices=48,
                                        location=start + Vector((0, -PORT[1] / 2, 0)),
                                        rotation=(math.pi / 2, 0, 0))
    port = bpy.context.object
    port.name = "air_port"
    port.data.materials.append(port_material)
    bev = port.modifiers.new("soft", "BEVEL")
    bev.width = 1.2
    bev.segments = 3
    bpy.ops.object.shade_smooth()

    curve = bpy.data.curves.new("air_tube", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = TUBE_R
    curve.bevel_resolution = 6
    curve.resolution_u = 32
    spl = curve.splines.new("BEZIER")
    pts = [start + Vector((0, -PORT[1] + 1, 0)),
           Vector((95, -170, 8)),
           Vector((340, -280, TUBE_R)),
           Vector((900, -420, TUBE_R))]
    spl.bezier_points.add(len(pts) - 1)
    for bp, co in zip(spl.bezier_points, pts):
        bp.co = co
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    # leave the fitting straight out of the side
    first = spl.bezier_points[0]
    first.handle_left_type = first.handle_right_type = "ALIGNED"
    first.handle_right = first.co + Vector((0, -45, 0))
    first.handle_left = first.co + Vector((0, 45, 0))
    tube = bpy.data.objects.new("air_tube", curve)
    bpy.context.collection.objects.link(tube)
    tube.data.materials.append(tube_material)
    return [port, tube]
