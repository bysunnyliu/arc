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


def _inset_profile(prof, d):
    """The side profile (XZ) offset inward by d, corners tripled so the NURBS seam rounds them softly."""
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
        pts += [c + (prev - c) * 0.12, c, c + (nxt - c) * 0.12]
    return [(p.x, p.y) for p in pts]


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
    sub.levels = sub.render_levels = 2
    obj.data.materials.append(material)
    for p in obj.data.polygons:
        p.use_smooth = True
    if carve is not None:
        cut = obj.modifiers.new("knee_seat", "BOOLEAN")
        cut.operation = "DIFFERENCE"
        cut.solver = "EXACT"
        cut.object = carve

    # welded seam: a thin bead around each triangular side, where the flat side meets the edge roll
    outline = _inset_profile(prof, ROUND * 0.9)
    seams = []
    for side in (-1, 1):
        y = side * (WIDTH / 2 - 0.4)
        curve = bpy.data.curves.new(f"seam_{'outer' if side < 0 else 'inner'}", "CURVE")
        curve.dimensions = "3D"
        curve.bevel_depth = 1.1
        curve.bevel_resolution = 3
        curve.resolution_u = 24
        spl = curve.splines.new("NURBS")
        spl.points.add(len(outline) - 1)
        for p, (x, z) in zip(spl.points, outline):
            p.co = (x, y, z, 1)
        spl.use_cyclic_u = True
        spl.order_u = 3
        c = bpy.data.objects.new(curve.name, curve)
        bpy.context.collection.objects.link(c)
        c.data.materials.append(seam_material)
        seams.append(c)
    return obj, seams


def make_tube(tube_material, port_material):
    """Air tube from a fitting low on the outer (-Y) side near the shin end, running off toward the camera."""
    start = Vector((42.0, -WIDTH / 2 + 2, 24.0))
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
