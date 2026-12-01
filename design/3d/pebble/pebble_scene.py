# /// script
# requires-python = "==3.11.*"
# dependencies = ["bpy==5.0.1"]
# ///
"""IMU pebbles: Blender scene + renders in the arc render style.

Builds a scene with two pebbles from the STLs that pebble.py writes, saves it
as ../arc_pebble_imu.blend and renders into ../../renders/.

    uv run pebble.py                                   # geometry first
    uv run pebble_scene.py                             # all views, final quality
    uv run pebble_scene.py front34 --samples 64 --width 1000   # quick preview

Views: front34 (both closed, three-quarter), top (top-down, caps glowing),
open (one closed, one open with the IMU board showing), hand (next to an
adult-size mannequin hand for scale), leg (worn on a seated mannequin leg,
one pebble on the thigh and one on the shin, on Clinic-blue straps),
sleeve_side / sleeve_front34 / sleeve_detail (the pair on a bent knit knee
sleeve with no leg inside, ghost-mannequin style; see pebble_sleeve.py),
sleeve_cushion (the sleeve lying down over the inflatable knee cushion;
see pebble_cushion.py), cushion (the cushion and its air tube alone, with
the knee seat the sleeve presses into its top, no sleeve).
hand and leg default to the Forest backdrop.

--solid swaps in the lid with no light window and the arc logo debossed in
its bottom-right corner (pebble_lid_solid; no cap), e.g.
arc_pebble_v2_top_solid_forest_hq.png.

--bg picks the backdrop: studio (the controller renders' warm white), or a
brand colour: forest, mint, teal, blue, linen. Non-studio backdrops add the
colour to the file name, e.g. arc_pebble_v2_hand_forest_hq.png.

Style matched to renders/arc_controller_v4_*_hq.png: seamless warm-white to
cool-grey backdrop, big soft lights, 90 mm lens, 3000 x 2400 PNG. Cycles on
the GPU (Metal), 256 samples + denoising (the controller renders used 512).
Units: 1 Blender unit = 1 mm, flat back of the pebble on Z = 0.
"""
import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pebble_hand import make_hand  # noqa: E402
from pebble_leg import make_leg, mounts  # noqa: E402
import pebble_cushion  # noqa: E402
import pebble_sleeve  # noqa: E402

HERE = Path(__file__).resolve().parent
BLEND = HERE.parent / "arc_pebble_imu.blend"
RENDERS = HERE.parent.parent / "renders"
NAME = "arc_pebble_v2_{view}{bg}_hq.png"
SLEEVE_VIEWS = ("sleeve_side", "sleeve_front34", "sleeve_detail", "sleeve_cushion", "cushion")
CUSHION_BEND = 40.0    # sleeve_cushion: gentle lying-down knee bend over the wedge

# arc palette (design/README.md)
SHELL = "#EDEAE3"
FLOOR = "#F0EDE6"      # studio backdrop (see BACKDROPS)
CAP = "#FFD7A6"        # frosted warm cap
GLOW = "#FFB45E"       # LED colour seen through the cap
PCB = "#1F6B4F"
CHIP = "#202422"
HAND = "#D9C2A7"       # neutral mannequin / clay tone (hand and leg)
STRAP = "#3466D6"      # Clinic blue, same as the controller strap
KNIT = ("#B3ADA2", "#CDC8BE")   # linen-grey heather knit: dark and light yarn
KNIT_INSIDE = "#8A857C"
SADDLE = "#8E8980"     # silicone saddle under each pebble on the sleeve
CUSHION = "#F5F3EF"    # white inflatable knee cushion

# backdrop: (floor colour, world colour) - brand colours from brand/arc_brand_kit_01.png
BACKDROPS = {
    "studio": ("#F0EDE6", "#B4BBC0"),
    "forest": ("#163F33", "#3B5C52"),
    "mint": ("#7BE0A6", "#9CC9B2"),
    "teal": ("#2FA58A", "#6E9C90"),
    "blue": ("#3466D6", "#7B8FBF"),
    "linen": ("#F1EDE4", "#C9C4B8"),
}
DEFAULT_BG = {"hand": "forest", "leg": "forest"}

# Pebble placements: (x, y, rotation about Z in degrees). A front-right, B back-left.
LAYOUT = {
    "front34": [(24, -16, -160), (-44, 30, -126)],
    "top": [(36, 0, -8), (-36, 0, 8)],
    "open": [(44, -22, -160), (-22, 30, -120)],
    "hand": [(88, 58, -150), (78, 182, -118)],
}


SEAM_Z = 8.0           # must match pebble.py
LID_OFFSET = (-62, -16)  # open view: where the lid sits relative to its base (world mm)
LID_TURN = 30


def lin(hex_color):
    """sRGB hex -> linear RGBA."""
    c = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


# ---------------------------------------------------------------- materials
def principled(name, color, rough, **kw):
    mat = bpy.data.materials.new(name)
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = lin(color)
    bsdf.inputs["Roughness"].default_value = rough
    for key, value in kw.items():
        bsdf.inputs[key].default_value = value
    return mat


def knit_material(name, dark, light, inside=False):
    """Heather knit on the sleeve's mm UVs: 1x1 rib with stitch rows, 2x2 rib on the cuffs."""
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.9
    bsdf.inputs["Sheen Weight"].default_value = 0.0 if inside else 0.7
    bsdf.inputs["Sheen Roughness"].default_value = 0.45
    bsdf.inputs["Sheen Tint"].default_value = (1.0, 0.98, 0.95, 1.0)

    def node(kind, **inputs):
        n = nodes.new(kind)
        for k, v in inputs.items():
            if k == "operation":
                n.operation = v
            else:
                n.inputs[k].default_value = v
        return n

    def math_op(op, a, b=None):
        n = nodes.new("ShaderNodeMath")
        n.operation = op
        for i, x in enumerate((a, b)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                links.new(x, n.inputs[i])
        return n.outputs[0]

    uv = nodes.new("ShaderNodeUVMap")
    uv.uv_map = "knit"
    sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(uv.outputs["UV"], sep.inputs[0])
    u, v = sep.outputs["X"], sep.outputs["Y"]

    def wave(coord, pitch):   # 0..1 ridges
        s = math_op("SINE", math_op("MULTIPLY", coord, 2 * math.pi / pitch))
        return math_op("ADD", math_op("MULTIPLY", s, 0.5), 0.5)

    # body: wales 1.5 mm apart, stitch rows 1.1 mm, rows offset per wale reads as V loops
    wales = math_op("POWER", wave(u, 1.5), 0.6)
    rows = wave(math_op("ADD", v, math_op("MULTIPLY", wave(u, 3.0), 0.55)), 1.1)
    body = math_op("MULTIPLY", wales, math_op("ADD", math_op("MULTIPLY", rows, 0.45), 0.55))
    # cuffs: deeper 2x2 rib, 3.2 mm pitch
    cuff = math_op("POWER", wave(u, 3.2), 0.8)
    d_end = math_op("MINIMUM", math_op("SUBTRACT", v, pebble_sleeve.S0), math_op("SUBTRACT", pebble_sleeve.S1, v))
    in_cuff = math_op("GREATER_THAN", pebble_sleeve.CUFF, d_end)
    height = nodes.new("ShaderNodeMix")
    height.data_type = "FLOAT"
    links.new(in_cuff, height.inputs["Factor"])
    links.new(body, height.inputs["A"])
    links.new(cuff, height.inputs["B"])

    # yarn fuzz
    tex = nodes.new("ShaderNodeTexCoord")
    fuzz = node("ShaderNodeTexNoise", Scale=4.0, Detail=8.0, Roughness=0.7)
    links.new(tex.outputs["Object"], fuzz.inputs["Vector"])
    h = math_op("ADD", height.outputs["Result"], math_op("MULTIPLY", fuzz.outputs["Fac"], 0.25))
    bump = node("ShaderNodeBump", Strength=0.45 if not inside else 0.25, Distance=0.6)
    links.new(h, bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    # heather: two yarn tones mixed with a stretched noise, darker in the grooves
    heather = node("ShaderNodeTexNoise", Scale=1.6, Detail=4.0)
    mapping = node("ShaderNodeMapping", Scale=(1.0, 0.25, 1.0))
    links.new(uv.outputs["UV"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], heather.inputs["Vector"])
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.38
    ramp.color_ramp.elements[0].color = lin(dark)
    ramp.color_ramp.elements[1].position = 0.62
    ramp.color_ramp.elements[1].color = lin(light)
    links.new(heather.outputs["Fac"], ramp.inputs["Fac"])
    shade = nodes.new("ShaderNodeMix")
    shade.data_type = "RGBA"
    shade.blend_type = "MULTIPLY"
    links.new(math_op("SUBTRACT", 1.0, math_op("MULTIPLY", h, 0.35)), shade.inputs["Factor"])
    links.new(ramp.outputs["Color"], shade.inputs["A"])
    shade.inputs["B"].default_value = (0.55, 0.53, 0.5, 1.0)
    links.new(shade.outputs["Result"], bsdf.inputs["Base Color"])
    return mat


def materials():
    return {
        # satin printed-and-finished shell; a touch of subsurface so edges read soft
        "shell": principled("shell_offwhite", SHELL, 0.42, **{
            "Subsurface Weight": 0.15, "Subsurface Radius": (1.2, 0.9, 0.7),
            "Subsurface Scale": 1.0}),
        # frosted translucent cap, lit from inside by the LED
        "cap": principled("cap_frosted_glow", CAP, 0.5, **{
            "Subsurface Weight": 1.0, "Subsurface Radius": (3.0, 1.8, 0.9),
            "Subsurface Scale": 1.0, "Emission Color": lin(GLOW),
            "Emission Strength": 2.2}),
        "pcb": principled("imu_pcb", PCB, 0.35),
        "chip": principled("imu_chip", CHIP, 0.3),
        "floor": principled("backdrop", FLOOR, 0.9),
        "hand": principled("hand_mannequin", HAND, 0.55, **{
            "Subsurface Weight": 0.35, "Subsurface Radius": (3.0, 1.5, 0.9),
            "Subsurface Scale": 1.0}),
        "strap": principled("strap_silicone", STRAP, 0.5),
        "knit": knit_material("knit_linen_grey", *KNIT),
        "knit_inside": knit_material("knit_inside", KNIT_INSIDE, KNIT[0], inside=True),
        # soft matte TPU film: rougher, more subsurface, only a faint sheen (a hard gloss read as plastic)
        "cushion": principled("cushion_inflatable", CUSHION, 0.5, **{
            "Subsurface Weight": 0.4, "Subsurface Radius": (2.5, 2.0, 1.5),
            "Subsurface Scale": 1.0, "Coat Weight": 0.1, "Coat Roughness": 0.5}),
        "seam": principled("cushion_seam", "#ECE9E3", 0.3),
        "tube": principled("air_tube_clear", "#F4F6F7", 0.08, **{
            "Transmission Weight": 1.0, "IOR": 1.48}),
        "saddle": principled("saddle_silicone", SADDLE, 0.55, **{
            "Subsurface Weight": 0.2, "Subsurface Radius": (1.5, 1.0, 0.8),
            "Subsurface Scale": 1.0}),
    }


# ---------------------------------------------------------------- scene
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 0.001
    scene.unit_settings.length_unit = "MILLIMETERS"
    return scene


def import_part(name, mat):
    bpy.ops.wm.stl_import(filepath=str(HERE / f"{name}.stl"))
    obj = bpy.context.selected_objects[0]
    obj.name = name
    obj.data.materials.append(mat)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(30))
    return obj


def imu_board(mats):
    """XIAO MG24 Sense and its LiPo, from the reference STLs pebble.py writes."""
    board = import_part("ref_xiao_mg24", mats["pcb"])
    board.name = "imu_board"
    battery = import_part("ref_battery", mats["chip"])
    battery.name = "battery"
    return [board, battery]


SOLID = False          # --solid: lid with no light window, arc logo debossed (no cap)


def pebble(tag, mats, x, y, rot, opened=False, matrix=None):
    """One pebble as a parented group: base + IMU, lid + cap (or the solid logo lid)."""
    root = bpy.data.objects.new(f"pebble_{tag}", None)
    bpy.context.collection.objects.link(root)
    base = import_part("pebble_base", mats["shell"])
    if SOLID:
        tops = [import_part("pebble_lid_solid", mats["shell"])]
    else:
        tops = [import_part("pebble_lid", mats["shell"]), import_part("pebble_cap", mats["cap"])]
    board, battery = imu_board(mats)
    for obj in (base, *tops, board, battery):
        obj.name = f"{obj.name}_{tag}"
        obj.parent = root
    if opened:
        # lid lifted off and set down to the left of the base, roof up.
        # LID_OFFSET is in world space; convert it into the root's frame.
        dx, dy = LID_OFFSET
        a = math.radians(-rot)
        local = (dx * math.cos(a) - dy * math.sin(a), dx * math.sin(a) + dy * math.cos(a), -SEAM_Z)
        for obj in tops:
            obj.location = local
            obj.rotation_euler = (0, 0, math.radians(LID_TURN))
    if matrix is not None:
        root.matrix_world = matrix
    else:
        root.location = (x, y, 0)
        root.rotation_euler = (0, 0, math.radians(rot))
    return root


def backdrop(mats, drop=0.0, scale=1.0):
    """Seamless sweep: floor curving up into a back wall behind the products."""
    bpy.ops.mesh.primitive_plane_add(size=1)
    sweep = bpy.context.object
    sweep.name = "backdrop"
    mesh = sweep.data
    verts, faces = [], []
    radius, depth, height, width = 260.0, 420.0, 700.0, 2400.0
    profile = [(-depth, 0.0)]  # (y, z) points
    for i in range(25):
        t = i / 24 * math.pi / 2
        profile.append((420 + radius * math.sin(t), radius * (1 - math.cos(t))))
    profile.append((420 + radius, height))
    for y, z in profile:
        verts += [(-width / 2, y, z), (width / 2, y, z)]
    for i in range(len(profile) - 1):
        a = 2 * i
        faces.append((a, a + 1, a + 3, a + 2))
    mesh.clear_geometry()
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for p in mesh.polygons:
        p.use_smooth = True
    sweep.data.materials.append(mats["floor"])
    sweep.location.z = -drop
    sweep.scale = (scale,) * 3
    return sweep


def area_light(name, loc, target, size, energy, color="#FFFFFF", size_y=None):
    data = bpy.data.lights.new(name, "AREA")
    data.shape = "RECTANGLE"
    data.size = size
    data.size_y = size_y or size
    data.energy = energy
    data.color = lin(color)[:3]
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return obj


def lights(scale=1.0, centre=(0, 0, 0)):
    # big soft key from the upper front-left, cooler fill from the right,
    # soft top light for the domes, and a weak back light to separate the rims.
    # scale grows the rig for bigger scenes (same light on the subject).
    c = Vector(centre)
    for name, loc, target, size, energy, color in (
            ("key", (-190, -170, 230), (0, 0, 0), 180, 1.5e6, "#FFF6EC"),
            ("fill", (300, -150, 110), (0, 10, 10), 220, 0.35e6, "#EEF3F8"),
            ("top", (0, -20, 340), (0, 0, 0), 200, 0.35e6, "#FFFFFF"),
            ("rim", (80, 260, 120), (0, 0, 10), 160, 0.1e6, "#F2F4F6")):
        area_light(name, c + Vector(loc) * scale, c + Vector(target) * scale,
                   size * scale, energy * scale ** 2, color)


def world(scene, color):
    w = bpy.data.worlds.new("world")
    scene.world = w
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = lin(color)
    bg.inputs["Strength"].default_value = 0.45


def camera(scene, view):
    data = bpy.data.cameras.new("cam")
    data.clip_start = 1
    data.clip_end = 10000
    cam = bpy.data.objects.new("cam", data)
    scene.collection.objects.link(cam)
    if view in SLEEVE_VIEWS:
        data.lens, loc, target = sleeve_camera(view)
        cam.location = loc
        cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.camera = cam
        return
    if view == "top":
        data.lens = 90
        cam.location = (0, 0, 470)
        target = (0, 0, 0)
    elif view == "leg":
        data.lens = 60
        cam.location = (330, -820, 170)
        target = (-85, 0, -120)
    elif view == "hand":
        data.lens = 70
        cam.location = (250, -170, 330)
        target = (24, 96, 6)
    else:
        data.lens = 90
        cam.location = (175, -285, 115) if view == "front34" else (175, -350, 175)
        target = (-10, 8, 7) if view == "front34" else (-14, 2, 4)
    cam.rotation_euler = (Vector(target) - Vector(cam.location)).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam


def sleeve_camera(view):
    """(lens, location, target) in world mm; the sleeve is turned so the knee points to +X."""
    rot = pebble_sleeve.display_rotation()
    if view == "sleeve_detail":
        thigh = rot @ pebble_sleeve.mounts()["thigh"]
        p = thigh.translation
        out = thigh.col[2].xyz
        loc = p + out * 260 + Vector((0, 0, 90)) + thigh.col[1].xyz * -40
        return 100, loc, p + out * 6
    if view == "sleeve_cushion":
        return 55, Vector((420, -900, 270)), Vector((5, -20, 100))
    if view == "cushion":   # closer, a little higher, so the knee seat in the top reads
        return 62, Vector((330, -560, 330)), Vector((15, -55, 40))
    centre = sleeve_centre()
    if view == "sleeve_side":
        # a little from above and behind, so the thigh opening shows the empty inside
        return 60, centre + Vector((155, -1090, 520)), centre + Vector((0, 0, -32))
    return 60, centre + Vector((710, -910, 465)), centre + Vector((-5, 0, -15))


def sleeve_centre():
    """Middle of the turned sleeve's bounding box (the knee sits ~90 mm right of it)."""
    return pebble_sleeve.display_rotation() @ pebble_sleeve.knee_point() + Vector((-87, 0, 9))


def sleeve_scene(mats, lying=False):
    """Ghost-mannequin knit sleeve with both pebbles on their saddles, turned for display.

    lying: gentler bend, lying down over the cushion; returns the cutting solid and the cushion heights.
    """
    pebble_sleeve.BEND = CUSHION_BEND if lying else pebble_sleeve.BEND_DEG
    root = bpy.data.objects.new("sleeve_root", None)
    bpy.context.collection.objects.link(root)
    parts = [pebble_sleeve.make_sleeve(mats["knit"], mats["knit_inside"])]
    parts += pebble_sleeve.make_pads(mats["saddle"])
    for tag, m in zip("AB", pebble_sleeve.mounts().values()):
        parts.append(pebble(tag, mats, 0, 0, 0, matrix=m))
    for obj in parts:
        obj.parent = root
    if lying:
        pose, height, end_h = lying_pose()
        solid = pebble_sleeve.make_solid()
        solid.parent = root
        root.matrix_world = pose
        bpy.context.view_layer.update()
        return solid, height, end_h
    root.matrix_world = pebble_sleeve.display_rotation()
    bpy.context.view_layer.update()
    sleeve = parts[0]
    zs = [(sleeve.matrix_world @ Vector(c)).z for c in sleeve.bound_box]
    return min(zs)


def lying_pose(floor_clear=8.0, rise=pebble_cushion.RISE):
    """Lying rotation with the knee over X = 0 and the lowest point of the sleeve just off the floor.

    Returns the matrix and the uncut cushion's (peak, end) heights: RISE above the sleeve's
    underside at the peak and at the ends, so the sleeve cuts a seat across the whole top.
    """
    rot = pebble_sleeve.lying_rotation()
    knee = rot @ pebble_sleeve.knee_point()
    pts = []
    for i in range(0, 221):
        s = pebble_sleeve.S0 + (pebble_sleeve.S1 - pebble_sleeve.S0) * i / 220
        for k in range(48):
            phi = 2 * math.pi * k / 48
            p = rot @ pebble_sleeve.surface(s, phi, pebble_sleeve._bump(s, phi) + pebble_sleeve.T)[0]
            pts.append((p.x - knee.x, p.z))
    lift = floor_clear - min(z for _, z in pts)

    def under(x0):   # sleeve underside height near x0, after lifting
        return min(z for x, z in pts if abs(x - x0) < 4) + lift

    half = pebble_cushion.HALF_LEN
    m = rot.copy()
    m.translation = Vector((-knee.x, 0, lift))
    return m, under(0) + rise, min(under(-half), under(half)) + rise


def render_settings(scene, samples, width):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.cycles.device = "GPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = width
    scene.render.resolution_y = round(width * 0.8)   # 3000 x 2400, 5:4
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_depth = "8"
    scene.render.use_stamp = False
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.35


def build(view, samples, width, bg):
    scene = reset()
    mats = materials()
    floor, sky = BACKDROPS[bg]
    mats["floor"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = lin(floor)
    if view in ("sleeve_cushion", "cushion"):
        solid, height, end_h = sleeve_scene(mats, lying=True)
        cushion, _ = pebble_cushion.make_cushion(mats["cushion"], mats["seam"], height, end_h, carve=solid)
        pebble_cushion.make_tube(mats["tube"], mats["cushion"], cushion)
        if view == "cushion":   # keep the sleeve only as the (unrendered) cutter for the knee seat
            for obj in solid.parent.children_recursive:
                obj.hide_render = True
        backdrop(mats, drop=0, scale=2.2)
        lights(scale=2.2, centre=(0, 0, 90))
    elif view in SLEEVE_VIEWS:
        low = sleeve_scene(mats)
        centre = sleeve_centre()
        backdrop(mats, drop=-(low - 80), scale=2.0)
        lights(scale=2.2, centre=tuple(centre))
    elif view == "leg":
        make_leg(mats["hand"], mats["strap"])
        for tag, m in zip("AB", mounts().values()):
            pebble(tag, mats, 0, 0, 0, matrix=m)
        backdrop(mats, drop=620, scale=2.2)
        lights(scale=2.6, centre=(-110, 0, -120))
        # soft wash on the back wall so the colour reads behind the leg
        area_light("wall_wash", (-100, 500, 500), (-100, 1500, -150), 900, 1.6e7)
    else:
        for tag, (x, y, rot) in zip("AB", LAYOUT[view]):
            pebble(tag, mats, x, y, rot, opened=(view == "open" and tag == "B"))
        if view == "hand":
            make_hand(mats["hand"])
        backdrop(mats)
        lights()
    world(scene, sky)
    camera(scene, view)
    render_settings(scene, samples, width)
    if view in SLEEVE_VIEWS:
        scene.view_settings.exposure = 0.6   # mid-grey knit fills most of the frame
    if view in ("sleeve_cushion", "cushion"):
        scene.view_settings.exposure = 0.45  # the white cushion takes a lot of the frame
    return scene


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("views", nargs="*", default=["front34", "top", "open"])
    ap.add_argument("--samples", type=int, default=256)   # denoised (OIDN)
    ap.add_argument("--width", type=int, default=3000)
    ap.add_argument("--out", type=Path, default=RENDERS)
    ap.add_argument("--solid", action="store_true", help="lid with no light window and the arc logo")
    ap.add_argument("--bg", choices=sorted(BACKDROPS), help="backdrop colour (default: studio; forest for hand)")
    args = ap.parse_args(argv)
    global SOLID
    SOLID = args.solid
    for view in args.views:
        bg = args.bg or DEFAULT_BG.get(view, "studio")
        scene = build(view, args.samples, args.width, bg)
        if view == "front34" and not SOLID:
            bpy.ops.wm.save_as_mainfile(filepath=str(BLEND))
            print("saved", BLEND)
        suffix = ("_solid" if SOLID else "") + ("" if bg == "studio" else f"_{bg}")
        scene.render.filepath = str(args.out / NAME.format(view=view, bg=suffix))
        bpy.ops.render.render(write_still=True)
        print("rendered", scene.render.filepath)


if __name__ == "__main__":
    main()
