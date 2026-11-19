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
one pebble on the thigh and one on the shin, on Clinic-blue straps).
hand and leg default to the Forest backdrop.

--bg picks the backdrop: studio (the controller renders' warm white), or a
brand colour: forest, mint, teal, blue, linen. Non-studio backdrops add the
colour to the file name, e.g. arc_pebble_v1_hand_forest_hq.png.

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

HERE = Path(__file__).resolve().parent
BLEND = HERE.parent / "arc_pebble_imu.blend"
RENDERS = HERE.parent.parent / "renders"
NAME = "arc_pebble_v1_{view}{bg}_hq.png"

# arc palette (design/README.md)
SHELL = "#EDEAE3"
FLOOR = "#F0EDE6"      # studio backdrop (see BACKDROPS)
CAP = "#FFD7A6"        # frosted warm cap
GLOW = "#FFB45E"       # LED colour seen through the cap
PCB = "#1F6B4F"
CHIP = "#202422"
HAND = "#D9C2A7"       # neutral mannequin / clay tone (hand and leg)
STRAP = "#3466D6"      # Clinic blue, same as the controller strap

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
    bpy.ops.mesh.primitive_cube_add(size=1, location=(1, -9, 2 + 0.8))
    board = bpy.context.object
    board.name = "imu_board"
    board.scale = (25, 20, 1.6)
    board.data.materials.append(mats["pcb"])
    bpy.ops.mesh.primitive_cube_add(size=1, location=(1, -9, 3.6 + 0.5))
    chip = bpy.context.object
    chip.name = "imu_chip"
    chip.scale = (4, 4, 1)
    chip.data.materials.append(mats["chip"])
    chip.parent = board
    chip.matrix_parent_inverse = board.matrix_world.inverted()
    return [board, chip]


def pebble(tag, mats, x, y, rot, opened=False, matrix=None):
    """One pebble as a parented group: base + IMU, lid + cap."""
    root = bpy.data.objects.new(f"pebble_{tag}", None)
    bpy.context.collection.objects.link(root)
    base = import_part("pebble_base", mats["shell"])
    lid = import_part("pebble_lid", mats["shell"])
    cap = import_part("pebble_cap", mats["cap"])
    board, chip = imu_board(mats)
    for obj in (base, lid, cap, board, chip):
        obj.name = f"{obj.name}_{tag}"
    for obj in (base, lid, cap, board):
        obj.parent = root
    if opened:
        # lid lifted off and set down to the left of the base, roof up.
        # LID_OFFSET is in world space; convert it into the root's frame.
        dx, dy = LID_OFFSET
        a = math.radians(-rot)
        local = (dx * math.cos(a) - dy * math.sin(a), dx * math.sin(a) + dy * math.cos(a), -SEAM_Z)
        for obj in (lid, cap):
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
    if view == "leg":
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
    return scene


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("views", nargs="*", default=["front34", "top", "open"])
    ap.add_argument("--samples", type=int, default=256)   # denoised (OIDN)
    ap.add_argument("--width", type=int, default=3000)
    ap.add_argument("--out", type=Path, default=RENDERS)
    ap.add_argument("--bg", choices=sorted(BACKDROPS), help="backdrop colour (default: studio; forest for hand)")
    args = ap.parse_args(argv)
    for view in args.views:
        bg = args.bg or DEFAULT_BG.get(view, "studio")
        scene = build(view, args.samples, args.width, bg)
        if view == "front34":
            bpy.ops.wm.save_as_mainfile(filepath=str(BLEND))
            print("saved", BLEND)
        suffix = "" if bg == "studio" else f"_{bg}"
        scene.render.filepath = str(args.out / NAME.format(view=view, bg=suffix))
        bpy.ops.render.render(write_still=True)
        print("rendered", scene.render.filepath)


if __name__ == "__main__":
    main()
