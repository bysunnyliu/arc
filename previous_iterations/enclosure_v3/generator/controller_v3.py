# /// script
# requires-python = ">=3.10"
# dependencies = ["manifold3d", "trimesh", "numpy", "rhino3dm", "networkx", "lxml"]
# ///
"""Controller pod enclosure v3: parametric generator.

Based on Soomin's v2 generator (controller.py on the enclosure-v2 branch), changed to:
  * hug the 3.5" CrowPanel + button column as tightly as the parts allow (v2: 140 x 128 x 52 mm)
  * look like the v4 hero render (arc_controller_v4_front34_hq.png): big rounded silhouette,
    soft front and back edges, white panel set 3 mm into an off-white rim, twin 29 mm buttons
    3 mm proud with a light ring around power, strap mounts on the sides, feet, seam near the back
  * use the parts actually bought (seller listings where not measured, marked MEASURE)

Parts (printed):
    front_shell    rim, walls, strap mounts, panel ledge, DC jack + Luer holes, vents,
                   4 corner bosses with M3 heat-set inserts           (off-white, face down)
    front_panel    drops into the rim from the front, rests on the ledge (glue or VHB tape);
                   screen window, button holes, inflate collar, CrowPanel + button-board posts
                                                                          (white, face down)
    rear_tray      back wall with every other part on it, 4 screw tubes  (off-white, back down)
    power_cap      29 mm, grey     inflate_cap   29 mm, green            (face down)
    light_ring     translucent ring around the power cap; LED ring glued to its back (flange down)
    cap_washer x2  glued on each cap stem behind the LED ring / inflate collar (keeps the cap in)
    foot x2        grey, glued + 2 pegs into the bottom                  (bottom down)

Coordinates: mm. X = width (+X right, seen from the front), Y = depth (-Y = front/screen),
Z = up. Body bottom at Z = 0; the feet stand 3.5 mm below it.
"""
from math import sqrt
from pathlib import Path

import numpy as np
import rhino3dm
import trimesh
from manifold3d import CrossSection, Manifold

# ---------------------------------------------------------------- body
W, H = 122.0, 124.0            # outside width (X) and height (Z)
Y_FRONT, Y_BACK = -25.0, 25.0  # outside front and back faces (50 mm deep)
SEAM_Y = Y_BACK - 9.5          # seam near the back, like v4 (9.5 mm from the back)
WALL = 2.0                     # side, top, bottom walls
BACK = 2.0                     # back wall
CORNER_R = 20.0                # rounded silhouette seen from the front (v4: 22 on 135 x 105)
R_FRONT, R_BACK = 5.0, 9.0     # soft front / back edges (v4: 5 and 9), printable: never steeper than 45 deg
LIP_T, LIP_H, LIP_GAP = 1.2, 3.0, 0.2   # tray lip slides into the front shell
GROOVE_W, GROOVE_D = 1.0, 0.6  # seam reveal groove (v4: 0.5 x 0.6)

# ---------------------------------------------------------------- recessed front panel (v4 look)
RIM = 6.0                      # off-white rim seen from the front (v4: 7.5)
INDENT = 3.0                   # panel face sits 3 mm behind the rim (v4: 3)
PANEL_T = 2.4
PANEL_GAP = 0.25               # shadow gap between rim and panel (v4: 0.4)
LEDGE_W, LEDGE_T = 1.2, 2.0    # ledge behind the panel: 1.2 mm overhang prints without support
Y_PANEL = Y_FRONT + INDENT     # panel front
Y_PANEL_BACK = Y_PANEL + PANEL_T

# ---------------------------------------------------------------- CrowPanel ESP32 3.5" (DIS05035H)
BOARD = (59.5, 101.5)          # PCB, X x Z (portrait, USB-C edge up)
BOARD_X0, BOARD_Z0 = -6.5, 7.6 # lower-left corner of the PCB, seen from the front
PCB_T = 1.6
LCD_T = 4.0                    # MEASURE: PCB front face to screen glass front
LCD = (56.0, 86.4)             # glass outline, X x Z (Elecrow overview drawing)
LCD_Z0 = 7.6                   # glass bottom edge above the PCB bottom edge
ACTIVE = (49.5, 74.0)          # visible picture (datasheet 48.96 x 73.44) + 0.5 mm
ACTIVE_DZ = -3.1               # picture sits 3.1 mm off-centre, away from the USB end
WINDOW_MARGIN, WINDOW_R = 1.5, 3.0   # window 1.5 mm past the picture, v4 corners: a thin dark glass edge shows
GLASS_POCKET = 1.6             # glass sits in a pocket on the panel back, so it shows close to the front (v4)
BACK_KEEP = 10.0               # parts + plugs behind the PCB
HOLES_IN = 3.8                 # mounting holes, in from each edge
BOARD_SCREW_R = 1.3            # M3 self-tapping into the post
SIDE_PLUGS = 12.0              # J6 / J7 plugs stick out of the left edge
USB_PLUG = 12.0                # MEASURE: 90 deg USB-C power pigtail above the top edge
USB_X = 0.27                   # USB-C centre across the board width, from the left

# ---------------------------------------------------------------- buttons, light ring
BTN_X = -34.0                  # button column centre
BTN_PITCH = 43.18              # 17 holes apart on the 3 x 7 cm button board
CAP_D = 29.0                   # both caps (v4: 29), same size and travel
CAP_CHAMFER = 0.8              # soft front edge (the v4 dish can't print face down)
STEM_D = 11.0
HALO_OD, HALO_ID = 35.6, 30.0  # translucent light ring round the power cap (v4: 35.6 / 30)
HALO_FLANGE_D, HALO_FLANGE_T = 38.0, 1.0
RING_OD, RING_ID, RING_T = 37.0, 22.9, 3.3   # DIYmall WS2812B 12-LED: ID 0.9 in (user), OD 37 (listing), PCB + LEDs
WASHER_D, WASHER_T = 26.0, 1.5
COLLAR_OD = 32.0               # inflate: same stop as the LED ring, printed on the panel
BTN_BOARD = (30.0, 70.0)       # 3 x 7 cm perfboard, X x Z
SWITCH = (6.0, 6.0, 3.5)       # MEASURE: kit 6 x 6 mm tact switch body; actuator 1.5 mm above it
ACT_H = 1.5
PRESS_GAP = 0.3                # stem end to actuator at rest
M2_PILOT_R = 0.8

# ---------------------------------------------------------------- rear tray parts (on the back wall)
# (name, x0, z0, size_x, size_z, height off the back wall)   MEASURE all of them
PUMP_HEAD, PUMP_HEAD_L = 25.4, 25.2     # measured v1 numbers (56 x 25.4 mm + 5 mm nozzle)
PUMP_MOTOR_D, PUMP_MOTOR_L = 24.6, 30.8
NOZZLE_L = 5.0
PUMP_X, PUMP_Z0 = 16.0, 14.0            # behind the CrowPanel, nozzle down
PUMP_BACK_GAP = 0.5
TIE = (2.0, 4.0)
VALVE = ("valve", 36.0, 72.0, 15.0, 35.0, 15.0)            # 0520-family 3-way valve: 35 x 15 x 15 mm (listings)
IRF_PUMP = ("irf520_pump", 6.0, 74.0, 26.0, 34.0, 18.0)    # IRF520 module: 34 x 26 x 18 mm (listings)
IRF_VALVE = ("irf520_valve", -43.0, 32.0, 34.0, 26.0, 18.0)
MT3608 = ("mt3608", 37.5, 22.0, 17.0, 36.0, 8.0)           # 36 x 17 x 6 mm + pot, standing
MCP = ("mcp23017", -45.0, 6.0, 38.0, 23.0, 9.0)            # Waveshare-type module 38 x 23 mm (PH2.0 + pins)
LOGIC = ("logic_board", -45.0, 60.0, 40.0, 60.0, 12.0)     # ELEGOO 4 x 6 cm perfboard, standing, parts toward the front
LOGIC_STANDOFF = 3.0
LOGIC_HOLE_IN = 2.0            # MEASURE: ELEGOO corner holes
FENCE_T, FENCE_H, FENCE_GAP = 1.2, 2.5, 0.5

Z_PORT = None                  # set below: DC jack and Luer at inflate-button height (v4)
Y_PORT = 3.0                   # just behind the CrowPanel and button board
DC_HOLE_D, DC_BODY = 8.2, (15.0, 11.0)    # MEASURE: thread unknown, 8.2 fits M8; drill out if yours is bigger
LUER_HOLE_D, LUER_BODY = 6.6, (11.0, 12.4)   # 1/4-28 UNF bulkhead (Hynec)

BOSS_R = 3.2                   # M3 heat-set insert boss
BOSS_D_DIAG = 11.0             # boss centre from the corner-arc centre, along the diagonal
INSERT_R, INSERT_DEPTH = 2.0, 6.0
SCREW_R, HEAD_R, HEAD_DEPTH = 1.7, 3.2, 3.2   # M3 x 14 cap screws from the back
BOSS_Y0 = 6.0                  # bosses start here (insert + screw tip fit above); a 45 deg corbel
                               # under each one runs into the corner wall, so they print without support

# strap mounts on the sides (v4: upper half of each side): separate grey parts, each held by
# 2 x M3 x 6 screws from inside into heat-set inserts at its front end
MOUNT_Z = (H / 2 + 7.0, H / 2 + 30.0)
MOUNT_OUT = 7.5                # sticks out of the side (v4: 5.3)
MOUNT_Y = (-17.5, SEAM_Y)
MOUNT_R = 2.6                  # v4 corner radius
MOUNT_SCREW_Y = -13.5
MOUNT_SCREWS_Z = (MOUNT_Z[0] + 5.0, MOUNT_Z[1] - 5.0)
STRAP_W, STRAP_T = 20.0, 2.5   # 20 mm webbing (v4 strap: 20 mm), not printed
SLOT = (1.0, 5.0)              # slot across the mount, from the wall outward

FOOT = (24.0, 22.0, 3.5)       # x, y, height below the body
FOOT_X = 28.0
BED = (220.0, 220.0)
GAP = 6.0
BED_MARGIN = 10.0

SEG = 72
OUT = Path(__file__).resolve().parent
RHINO_FILE = OUT.parent / "arc_controller_enclosure_v3.3dm"


# ---------------------------------------------------------------- helpers
def box(x0, y0, z0, x1, y1, z1):
    return Manifold.cube((x1 - x0, y1 - y0, z1 - z0)).translate((x0, y0, z0))


def cyl_y(x, z, y0, y1, r):
    return Manifold.cylinder(y1 - y0, r, circular_segments=SEG).rotate((90, 0, 0)).translate((x, y1, z))


def cone_y(x, z, y0, y1, r0, r1):
    return Manifold.cylinder(y1 - y0, r1, r0, circular_segments=SEG).rotate((90, 0, 0)).translate((x, y1, z))


def cyl_x(y, z, x0, x1, r):
    return Manifold.cylinder(x1 - x0, r, circular_segments=SEG).rotate((0, 90, 0)).translate((x0, y, z))


def cyl_z(x, y, z0, z1, r):
    return Manifold.cylinder(z1 - z0, r, circular_segments=SEG).translate((x, y, z0))


def teardrop_x(y, z, x0, x1, r):
    """Hole along X with a 45 deg tip toward +Y (up when the front shell prints face down)."""
    cs = CrossSection.circle(r, SEG) + CrossSection.circle(0.05, 8).translate((0, r * sqrt(2)))
    return cs.hull().extrude(x1 - x0).rotate((0, 90, 0)).translate((x0, y, z))


def rounded_xz(x0, z0, x1, z1, r, y0, y1):
    cs = CrossSection.square((x1 - x0 - 2 * r, z1 - z0 - 2 * r)).translate((x0 + r, z0 + r)).offset(r, circular_segments=SEG)
    return cs.extrude(y1 - y0).rotate((90, 0, 0)).translate((0, y1, 0))


def union(parts):
    parts = list(parts)
    return Manifold.batch_boolean(parts, 0) if parts else Manifold()


def outline(inset):
    r = max(CORNER_R - inset, 0.5)
    return CrossSection.square((W - 2 * inset - 2 * r, H - 2 * inset - 2 * r)) \
        .translate((-W / 2 + inset + r, inset + r)).offset(r, circular_segments=SEG)


def body_xz(inset, y0, y1):
    """The outline seen from the front, shrunk by `inset`, between y0 and y1 (straight)."""
    return outline(inset).extrude(y1 - y0).rotate((90, 0, 0)).translate((0, y1, 0))


def edge_inset(t, R):
    """Rounded edge that never overhangs more than 45 deg: a 45 deg chamfer near the face,
    then a circular fillet. t = distance from the face."""
    if t >= R:
        return 0.0
    t45 = R * (1 - 1 / sqrt(2))
    if t >= t45:
        return R - sqrt(R * R - (R - t) ** 2)
    return t45 + (t45 - t)


def profile_inset(y):
    return max(edge_inset(y - Y_FRONT, R_FRONT), edge_inset(Y_BACK - y, R_BACK))


def hull_slices(ys, inset_of_y):
    pts = []
    for y in ys:
        for poly in outline(inset_of_y(y)).to_polygons():
            pts += [(x, y, z) for x, z in poly]
    return Manifold.hull_points(pts)


def outer_body():
    ys = sorted(set([Y_FRONT + t for t in np.linspace(0, R_FRONT, 14)] +
                    [Y_BACK - t for t in np.linspace(0, R_BACK, 18)]))
    return hull_slices(ys, profile_inset)


def cavity_body(y0, y1):
    ys = sorted(set([y0, y1] + [y for y in (Y_BACK - t for t in np.linspace(0, R_BACK, 18)) if y0 <= y <= y1]))
    # wall measured square to the curved back is thinner than across it: add 0.6 mm there
    return hull_slices(ys, lambda y: profile_inset(y) + WALL + (0.6 if profile_inset(y) > 0 else 0.0))


def arc_centres():
    cx, cz = W / 2 - CORNER_R, CORNER_R
    return [(sx * cx, cz if sz < 0 else H - cz, sx, sz) for sx in (-1, 1) for sz in (-1, 1)]


SCREWS = [(x + sx * BOSS_D_DIAG / sqrt(2), z + sz * BOSS_D_DIAG / sqrt(2)) for x, z, sx, sz in arc_centres()]


# ---------------------------------------------------------------- derived layout
def screen_centre():
    cx = BOARD_X0 + BOARD[0] / 2
    cz = BOARD_Z0 + LCD_Z0 + LCD[1] / 2 + ACTIVE_DZ
    return cx, cz


BTN_Z_MID = screen_centre()[1]                 # button pair centred on the picture
BTN_Z_POWER = BTN_Z_MID + BTN_PITCH / 2
BTN_Z_INFLATE = BTN_Z_MID - BTN_PITCH / 2
Z_PORT = BTN_Z_INFLATE


def button_stack():
    """y positions: halo flange back = LED ring front, ring back = cap stop, actuator top, board front."""
    y_ring0 = Y_PANEL_BACK + HALO_FLANGE_T
    y_stop = y_ring0 + RING_T                  # washer rests against the ring (power) / collar (inflate)
    y_stem_end = y_stop + WASHER_T
    y_act = y_stem_end + PRESS_GAP
    y_board = y_act + ACT_H + SWITCH[2]
    return y_ring0, y_stop, y_stem_end, y_act, y_board


def holes_xz():
    bx, bz = BOARD
    return [(BOARD_X0 + dx, BOARD_Z0 + dz) for dx in (HOLES_IN, bx - HOLES_IN) for dz in (HOLES_IN, bz - HOLES_IN)]


def button_board_holes():
    """4 posts between the two caps, clear of the LED ring and the inflate collar."""
    return [(BTN_X + sx * 12.0, BTN_Z_MID + sz * 3.0) for sx in (-1, 1) for sz in (-1, 1)]


def pump_axis_y():
    return Y_BACK - BACK - PUMP_BACK_GAP - PUMP_HEAD / 2


# ---------------------------------------------------------------- reference parts
def board_ref():
    bx, bz = BOARD
    x0, z0 = BOARD_X0, BOARD_Z0
    y_glass = Y_PANEL_BACK - GLASS_POCKET
    y_pcb = y_glass + LCD_T
    lcd_x0 = x0 + (bx - LCD[0]) / 2
    return {
        "crowpanel_pcb": box(x0, y_pcb, z0, x0 + bx, y_pcb + PCB_T, z0 + bz),
        "crowpanel_lcd": box(lcd_x0, y_glass, z0 + LCD_Z0, lcd_x0 + LCD[0], y_pcb, z0 + LCD_Z0 + LCD[1]),
        "crowpanel_back_parts": box(x0 + 1, y_pcb + PCB_T, z0 + 1, x0 + bx - 1, y_pcb + PCB_T + BACK_KEEP, z0 + bz - 1),
        # J7 (GPIO_D) and J6 (I2C) sit ~31 and ~51 mm above the bottom (78 / 58 mm from the USB end);
        # J10 (UART0, ~73 mm up) stays empty, so it needs no plug room
        "keepout_j6_j7_plugs": box(x0 - SIDE_PLUGS, y_pcb + PCB_T, z0 + 17, x0, y_pcb + PCB_T + 8, z0 + 51),
        "keepout_usb_pigtail": box(x0 + bx * USB_X - 6, y_pcb, z0 + bz, x0 + bx * USB_X + 6,
                                   y_pcb + PCB_T + 8, z0 + bz + USB_PLUG),
    }


def front_ref():
    y_ring0, y_stop, y_stem_end, y_act, y_board = button_stack()
    bx, bz = BTN_BOARD
    parts = {
        "button_board": box(BTN_X - bx / 2, y_board, BTN_Z_MID - bz / 2, BTN_X + bx / 2, y_board + 1.6 + 2.0, BTN_Z_MID + bz / 2),
        "led_ring": cyl_y(BTN_X, BTN_Z_POWER, y_ring0, y_stop, RING_OD / 2)
        - cyl_y(BTN_X, BTN_Z_POWER, y_ring0 - 1, y_stop + 1, RING_ID / 2),
    }
    for z, n in ((BTN_Z_POWER, "power"), (BTN_Z_INFLATE, "inflate")):
        s = SWITCH
        parts[f"switch_{n}"] = box(BTN_X - s[0] / 2, y_board - s[2], z - s[1] / 2, BTN_X + s[0] / 2, y_board, z + s[1] / 2)
        parts[f"switch_{n}_actuator"] = cyl_y(BTN_X, z, y_act, y_board - s[2], 1.75)
    return parts


def tray_ref():
    yb = Y_BACK - BACK
    parts = {}
    for name, x0, z0, sx, sz, h in (VALVE, IRF_PUMP, IRF_VALVE, MT3608, MCP):
        parts[name] = box(x0, yb - h, z0, x0 + sx, yb, z0 + sz)
    n, x0, z0, sx, sz, h = LOGIC
    parts[n] = box(x0, yb - LOGIC_STANDOFF - 1.6 - h, z0, x0 + sx, yb - LOGIC_STANDOFF, z0 + sz)
    yc, h = pump_axis_y(), PUMP_HEAD / 2
    z_motor = PUMP_Z0 + PUMP_HEAD_L
    parts["pump_head"] = box(PUMP_X - h, yc - h, PUMP_Z0, PUMP_X + h, yc + h, z_motor)
    parts["pump_motor"] = cyl_z(PUMP_X, yc, z_motor, z_motor + PUMP_MOTOR_L, PUMP_MOTOR_D / 2)
    parts["pump_nozzle"] = cyl_z(PUMP_X, yc, PUMP_Z0 - NOZZLE_L, PUMP_Z0, 2.5)
    parts["dc_jack_body"] = cyl_x(Y_PORT, Z_PORT, -W / 2 + WALL, -W / 2 + WALL + DC_BODY[0], DC_BODY[1] / 2)
    parts["luer_inside"] = cyl_x(Y_PORT, Z_PORT, W / 2 - WALL - LUER_BODY[0], W / 2 - WALL, LUER_BODY[1] / 2)
    return parts


def outside_ref():
    """Not checked for fit: the strap and the outside of the ports (for the Rhino file and renders)."""
    parts = {
        "dc_jack_outside": cyl_x(Y_PORT, Z_PORT, -W / 2 - 3.0, -W / 2, 5.5),
        "luer_outside": cyl_x(Y_PORT, Z_PORT, W / 2, W / 2 + 1.2, 6.2) + cyl_x(Y_PORT, Z_PORT, W / 2 + 1.2, W / 2 + 8.5, 4.0),
    }
    return parts


def strap_mesh():
    """20 mm webbing from the left mount, up and over the top, into the right mount (v4 shape)."""
    sx = W / 2 + (SLOT[0] + SLOT[1]) / 2
    z_in, z_top = MOUNT_Z[0] + 2, H - 6.0
    b = 46.0
    pts = [(-sx, z_in + (z_top - z_in) * i / 10) for i in range(10)]
    pts += [(sx * np.cos(a), z_top + b * np.sin(a)) for a in np.linspace(np.pi, 0, 121)]
    pts += [(sx, z_top - (z_top - z_in) * i / 10) for i in range(1, 11)]
    y0 = (MOUNT_Y[0] + MOUNT_Y[1]) / 2 + 3.75 - STRAP_W / 2
    verts, faces = [], []
    for i, (x, z) in enumerate(pts):
        p0, p1 = np.array(pts[max(i - 1, 0)]), np.array(pts[min(i + 1, len(pts) - 1)])
        t = (p1 - p0) / np.linalg.norm(p1 - p0)
        n = np.array([t[1], -t[0]]) * STRAP_T / 2
        for (dx, dz) in (n, -n):
            for y in (y0, y0 + STRAP_W):
                verts.append((x + dx, y, z + dz))
    k = len(pts)
    for i in range(k - 1):
        a, b_ = 4 * i, 4 * (i + 1)
        for q in ((0, 1), (1, 3), (3, 2), (2, 0)):
            faces += [(a + q[0], b_ + q[0], b_ + q[1]), (a + q[0], b_ + q[1], a + q[1])]
    faces += [(0, 1, 3), (0, 3, 2), (4 * (k - 1), 4 * (k - 1) + 3, 4 * (k - 1) + 1), (4 * (k - 1), 4 * (k - 1) + 2, 4 * (k - 1) + 3)]
    tm = trimesh.Trimesh(np.array(verts), np.array(faces), process=True)
    tm.merge_vertices()
    return tm


# ---------------------------------------------------------------- printed parts
def strap_mount(side):
    """v4-style rounded block with a slot for 20 mm webbing and a small release tab. Printed
    lying on its wall face; 2 heat-set inserts in its front end take the screws from inside."""
    y0, y1 = MOUNT_Y
    z0, z1 = MOUNT_Z
    P = MOUNT_OUT

    def rr(inset, x):
        cs = CrossSection.square((y1 - y0 - 2 * MOUNT_R, z1 - z0 - 2 * MOUNT_R)).translate((y0 + MOUNT_R, z0 + MOUNT_R)) \
            .offset(MOUNT_R - inset, circular_segments=SEG)
        return [(x, u, v) for poly in cs.to_polygons() for u, v in poly]
    m = Manifold.hull_points(rr(0, 0.0) + rr(0, P - 1.0) + rr(1.0, P))      # soft outer edge
    s0 = y1 - 3.5 - (STRAP_W + 1.0)
    m = m - box(SLOT[0], s0, z0 - 1, SLOT[1], s0 + STRAP_W + 1.0, z1 + 1)
    yc, zt = s0 + (STRAP_W + 1.0) / 2, z0 + 6.2       # v4 release tab: 13 x 4.8 pill on the outer face
    m = m + box(P - 0.3, yc - 4.1, zt - 2.4, P + 1.2, yc + 4.1, zt + 2.4) \
        + cyl_x(yc - 4.1, zt, P - 0.3, P + 1.2, 2.4) + cyl_x(yc + 4.1, zt, P - 0.3, P + 1.2, 2.4)
    for z in MOUNT_SCREWS_Z:
        m = m - cyl_x(MOUNT_SCREW_Y, z, -1, 5.0, INSERT_R)
    m = m.translate((W / 2, 0, 0))
    if side < 0:
        m = m.mirror((1, 0, 0))
    return m


def build(box_only=False):
    outer = outer_body()
    cavity = cavity_body(Y_PANEL_BACK, Y_BACK - BACK)
    pocket = body_xz(RIM, Y_FRONT - 1, Y_PANEL_BACK + 0.01)
    ledge = body_xz(RIM - 0.5, Y_PANEL_BACK, Y_PANEL_BACK + LEDGE_T) - body_xz(RIM + LEDGE_W, Y_PANEL_BACK - 1, Y_PANEL_BACK + LEDGE_T + 1)
    shell = (outer - cavity - pocket) + (ledge ^ outer)
    groove = body_xz(-1, SEAM_Y - GROOVE_W / 2, SEAM_Y + GROOVE_W / 2) - body_xz(GROOVE_D, SEAM_Y - 1, SEAM_Y + 1)
    shell = shell - groove
    front_half = box(-100, Y_FRONT - 1, -10, 100, SEAM_Y, 200)
    rear_half = box(-100, SEAM_Y, -10, 100, Y_BACK + 1, 200)
    y_ring0, y_stop, y_stem_end, y_act, y_board = button_stack()

    # ---------------- front shell
    front = shell ^ front_half
    for side in (-1, 1):
        for z in MOUNT_SCREWS_Z:
            front = front - cyl_x(MOUNT_SCREW_Y, z, side * W / 2 - 3, side * W / 2 + 3, 1.7)
    # corner bosses (behind the CrowPanel) with a web into the corner, up to the seam
    bosses = []
    for (x, z), (_, _, sx, sz) in zip(SCREWS, arc_centres()):
        b = cyl_y(x, z, BOSS_Y0, SEAM_Y, BOSS_R)
        # corbel: the boss slid 12 mm out along the corner diagonal and 12 mm toward the front,
        # hulled with the boss -> a 45 deg underside that ends inside the corner wall
        d = 12.0 / sqrt(2)
        ring = [(x + BOSS_R * np.cos(a), z + BOSS_R * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 48, endpoint=False)]
        pts = [(u, BOSS_Y0, v) for u, v in ring] + [(u + sx * d, BOSS_Y0 - 12.0, v + sz * d) for u, v in ring] \
            + [(u, SEAM_Y, v) for u, v in ring] + [(u + sx * d, SEAM_Y, v + sz * d) for u, v in ring]
        bosses.append(b + Manifold.hull_points(pts))
    front = front + (union(bosses) ^ outer_body() ^ front_half)
    for x, z in SCREWS:
        front = front - cyl_y(x, z, SEAM_Y - INSERT_DEPTH, SEAM_Y + 1, INSERT_R)
        front = front - cyl_y(x, z, SEAM_Y - INSERT_DEPTH - 6, SEAM_Y, SCREW_R)
    # DC jack (left) and Luer bulkhead (right): mid depth, inflate-button height (v4 ports)
    front = front - teardrop_x(Y_PORT, Z_PORT, -W / 2 - 1, -W / 2 + WALL + 1.5, DC_HOLE_D / 2)
    front = front - teardrop_x(Y_PORT, Z_PORT, W / 2 - WALL - 1.5, W / 2 + 1, LUER_HOLE_D / 2)
    # exhaust vents in the bottom, between the feet
    for i in range(5):
        x = -12 + i * 5.5
        front = front - box(x, -10, -1, x + 2.2, 6, WALL + 1)
    # feet: two pegs each
    for fx in (-FOOT_X, FOOT_X):
        for dx in (-7.0, 7.0):
            front = front - cyl_z(fx + dx, -2.0, -1, WALL + 1, 1.65)

    # ---------------- front panel (drops in from the front, rests on the ledge)
    pr = CORNER_R - RIM - PANEL_GAP
    panel = rounded_xz(-W / 2 + RIM + PANEL_GAP, RIM + PANEL_GAP, W / 2 - RIM - PANEL_GAP, H - RIM - PANEL_GAP,
                       pr, Y_PANEL, Y_PANEL_BACK)
    ax, az = ACTIVE
    cx, cz = screen_centre()
    m = WINDOW_MARGIN
    win = rounded_xz(cx - ax / 2 - m, cz - az / 2 - m, cx + ax / 2 + m, cz + az / 2 + m, WINDOW_R, Y_PANEL - 1, Y_PANEL_BACK + 1)
    gx0 = BOARD_X0 + (BOARD[0] - LCD[0]) / 2
    glass_pocket = rounded_xz(gx0 - 0.3, BOARD_Z0 + LCD_Z0 - 0.3, gx0 + LCD[0] + 0.3, BOARD_Z0 + LCD_Z0 + LCD[1] + 0.3, 1.0,
                              Y_PANEL_BACK - GLASS_POCKET, Y_PANEL_BACK + 1)
    panel = panel - win - glass_pocket
    panel = panel - cyl_y(BTN_X, BTN_Z_POWER, Y_PANEL - 1, Y_PANEL_BACK + 1, HALO_OD / 2 + 0.2)
    panel = panel - cyl_y(BTN_X, BTN_Z_INFLATE, Y_PANEL - 1, Y_PANEL_BACK + 1, CAP_D / 2 + 0.3)
    # inflate collar: same stop plane as the LED ring, 45 deg inside so it prints face down
    collar = cyl_y(BTN_X, BTN_Z_INFLATE, Y_PANEL_BACK - 0.01, y_stop - 1.0, COLLAR_OD / 2) \
        + cone_y(BTN_X, BTN_Z_INFLATE, y_stop - 1.01, y_stop, COLLAR_OD / 2, COLLAR_OD / 2 - 1.0) \
        - cyl_y(BTN_X, BTN_Z_INFLATE, Y_PANEL_BACK - 1, y_ring0, CAP_D / 2 + 0.3) \
        - cone_y(BTN_X, BTN_Z_INFLATE, y_ring0 - 0.01, y_stop + 0.01, CAP_D / 2 + 0.3, CAP_D / 2 + 0.3 - (y_stop - y_ring0))
    collar = collar - cyl_y(BTN_X, BTN_Z_INFLATE, y_ring0, y_stop + 1, RING_ID / 2)
    y_pcb = Y_PANEL_BACK - GLASS_POCKET + LCD_T
    posts = [cyl_y(x, z, Y_PANEL_BACK - 0.01, y_pcb, 2.7) for x, z in holes_xz()]
    posts += [cyl_y(x, z, Y_PANEL_BACK - 0.01, y_board, 2.6) for x, z in button_board_holes()]
    panel = panel + collar + union(posts)
    for x, z in holes_xz():
        panel = panel - cyl_y(x, z, Y_PANEL + 0.8, y_pcb + 1, BOARD_SCREW_R)
    for x, z in button_board_holes():
        panel = panel - cyl_y(x, z, Y_PANEL + 0.8, y_board + 1, M2_PILOT_R)

    # ---------------- rear tray
    tray = shell ^ rear_half
    lip = body_xz(WALL + LIP_GAP, SEAM_Y - LIP_H, SEAM_Y + 0.01) - body_xz(WALL + LIP_GAP + LIP_T, SEAM_Y - LIP_H - 1, SEAM_Y + 1)
    w = LIP_GAP + LIP_T
    for i in range(10):
        inner = WALL + w * (1 - i / 10)
        y1 = SEAM_Y + (i + 1) * 2 * w / 10
        lip = lip + (body_xz(WALL - 0.3, SEAM_Y - 0.2, y1) - body_xz(inner, SEAM_Y - 1, y1 + 1))
    tray = tray + lip
    yb = Y_BACK - BACK
    tubes = []
    for (x, z), (_, _, sx, sz) in zip(SCREWS, arc_centres()):
        d = 12.0 / sqrt(2)          # web: the tube slid out into the corner wall
        ring = [(x + BOSS_R * np.cos(a), z + BOSS_R * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 48, endpoint=False)]
        pts = [(u + du, yy, v + dv) for u, v in ring for yy in (SEAM_Y, yb + 0.5) for du, dv in ((0, 0), (sx * d, sz * d))]
        tubes.append(Manifold.hull_points(pts))
    tray = tray + (union(tubes) ^ outer_body() ^ rear_half)
    for x, z in SCREWS:
        tray = tray - cyl_y(x, z, SEAM_Y - 1, Y_BACK + 1, SCREW_R)
        tray = tray - cyl_y(x, z, Y_BACK - HEAD_DEPTH, Y_BACK + 1, HEAD_R)
    tray = tray - union([cyl_y(x, z, SEAM_Y - LIP_H - 1, SEAM_Y + 0.5, BOSS_R + 0.4) for x, z in SCREWS])

    adds, cuts = [], []
    for name, x0, z0, sx, sz, h in (VALVE, IRF_PUMP, IRF_VALVE, MT3608, MCP):
        g, t = FENCE_GAP, FENCE_T
        outer_f = box(x0 - g - t, yb - FENCE_H, z0 - g - t, x0 + sx + g + t, yb + 0.5, z0 + sz + g + t)
        inner_f = box(x0 - g, yb - FENCE_H - 1, z0 - g, x0 + sx + g, yb + 1, z0 + sz + g)
        gaps = box(x0 + sx * 0.3, yb - FENCE_H - 1, z0 - 5, x0 + sx * 0.7, yb + 1, z0 + sz + 5)
        adds.append(outer_f - inner_f - gaps)
    n, x0, z0, sx, sz, h = LOGIC
    lh = [(x0 + dx, z0 + dz) for dx in (LOGIC_HOLE_IN, sx - LOGIC_HOLE_IN) for dz in (LOGIC_HOLE_IN, sz - LOGIC_HOLE_IN)]
    adds += [cyl_y(x, z, yb - LOGIC_STANDOFF, yb + 0.5, 2.6) for x, z in lh]
    cuts += [cyl_y(x, z, yb - LOGIC_STANDOFF - 1, yb - 0.6, M2_PILOT_R) for x, z in lh]
    yc, r = pump_axis_y(), PUMP_MOTOR_D / 2 + 0.3
    z_motor = PUMP_Z0 + PUMP_HEAD_L
    for z in (z_motor + 10, z_motor + PUMP_MOTOR_L - 10):
        adds.append(box(PUMP_X - r - 3, yc, z, PUMP_X + r + 3, yb + 0.5, z + 6) - cyl_z(PUMP_X, yc, z - 1, z + 7, r))
        for s in (-1, 1):
            xs = PUMP_X + s * (r + 4.5)
            cuts.append(box(xs - TIE[1] / 2 + 0.5, yb - 1, z + 1, xs + TIE[1] / 2 - 0.5, Y_BACK + 1, z + 1 + TIE[1]))
    if box_only:
        adds, cuts = [], []
    tray = tray + (union(adds) ^ cavity_body(SEAM_Y - 12, Y_BACK - BACK))
    if cuts:
        tray = tray - union(cuts)

    # ---------------- small parts
    caps = {}
    for name, z in (("power_cap", BTN_Z_POWER), ("inflate_cap", BTN_Z_INFLATE)):
        y_head_back = y_ring0 - 0.8                     # 0.8 mm before the LED ring / collar step
        k = CAP_CHAMFER
        head = cone_y(BTN_X, z, Y_FRONT, Y_FRONT + k, CAP_D / 2 - k, CAP_D / 2) + cyl_y(BTN_X, z, Y_FRONT + k - 0.01, y_head_back, CAP_D / 2)
        stem = cyl_y(BTN_X, z, y_head_back - 0.01, y_stem_end, STEM_D / 2)
        caps[name] = head + stem
    halo = cyl_y(BTN_X, BTN_Z_POWER, Y_PANEL, Y_PANEL_BACK, HALO_OD / 2) \
        + cyl_y(BTN_X, BTN_Z_POWER, Y_PANEL_BACK - 0.01, y_ring0, HALO_FLANGE_D / 2) \
        - cyl_y(BTN_X, BTN_Z_POWER, Y_PANEL - 1, y_ring0 + 1, HALO_ID / 2)
    washers = {f"cap_washer_{n}": cyl_y(BTN_X, z, y_stop, y_stop + WASHER_T, WASHER_D / 2)
               - cyl_y(BTN_X, z, y_stop - 1, y_stop + WASHER_T + 1, STEM_D / 2 + 0.15)
               for n, z in (("power", BTN_Z_POWER), ("inflate", BTN_Z_INFLATE))}
    feet = {}
    for n, fx in (("foot_left", -FOOT_X), ("foot_right", FOOT_X)):
        fxs, fys, fh = FOOT
        cs = CrossSection.square((fxs - 5, fys - 5)).translate((fx - fxs / 2 + 2.5, -2.0 - fys / 2 + 2.5)).offset(2.5, circular_segments=SEG)
        foot = cs.extrude(fh).translate((0, 0, -fh))
        for dx in (-7.0, 7.0):
            foot = foot + cyl_z(fx + dx, -2.0, -0.01, 1.8, 1.5)
        feet[n] = foot

    printed = {"front_shell": front, "front_panel": panel, "rear_tray": tray,
               "power_cap": caps["power_cap"], "inflate_cap": caps["inflate_cap"], "light_ring": halo,
               **washers, **feet, "strap_mount_left": strap_mount(-1), "strap_mount_right": strap_mount(1)}
    refs = {**board_ref(), **front_ref(), **tray_ref()}
    return printed, refs


# ---------------------------------------------------------------- fit report
MOVING = {"power_cap", "inflate_cap"}
TOUCHING = [  # pairs that are meant to touch or nest (checked by eye in the Rhino file)
    {"front_shell", "rear_tray"}, {"front_panel", "front_shell"}, {"light_ring", "front_panel"},
    {"cap_washer_power", "power_cap"}, {"cap_washer_inflate", "inflate_cap"},
    {"foot_left", "front_shell"}, {"foot_right", "front_shell"},
    {"strap_mount_left", "front_shell"}, {"strap_mount_right", "front_shell"},
]


def fit_report(printed, refs):
    names = list(printed) + list(refs)
    solids = {**printed, **refs}
    problems = []
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            if {a, b} in TOUCHING:
                continue
            v = (solids[a] ^ solids[b]).volume()
            if v > 0.5:
                problems.append((v, a, b))
    inside = body_xz(0, Y_FRONT - 2, Y_BACK)
    for n, s in refs.items():
        out = s.volume() - (s ^ inside).volume()
        if out > 0.5:
            problems.append((out, n, "outside the case"))
    return sorted(problems, reverse=True)


# ---------------------------------------------------------------- export (as in v2)
def to_trimesh(m):
    mesh = m.to_mesh()
    tris = np.asarray(mesh.tri_verts).copy()
    remap = np.arange(len(mesh.vert_properties))
    remap[np.asarray(mesh.merge_from_vert, dtype=int)] = np.asarray(mesh.merge_to_vert, dtype=int)
    # keep manifold's own vertex merge only: rounding-based merging collapsed slivers at the
    # lip corners and opened holes
    tm = trimesh.Trimesh(np.asarray(mesh.vert_properties)[:, :3], remap[tris], process=False)
    tm.remove_unreferenced_vertices()
    return tm


def to_rhino(tm, dx=0.0, dy=0.0, dz=0.0):
    rm = rhino3dm.Mesh()
    for x, y, z in tm.vertices:
        rm.Vertices.Add(float(x + dx), float(y + dy), float(z + dz))
    for a, b, c in tm.faces:
        rm.Faces.AddFace(int(a), int(b), int(c))
    rm.Normals.ComputeNormals()
    rm.Compact()
    return rm


# rotation about X: +90 puts the front (-Y) face down, -90 the back (+Y) face down, 0 the bottom
PRINT_POSE = {"front_shell": 90, "front_panel": 90, "rear_tray": -90, "power_cap": 90, "inflate_cap": 90,
              "light_ring": -90, "cap_washer_power": 90, "cap_washer_inflate": 90, "foot_left": 0, "foot_right": 0,
              "strap_mount_left": (0, 90), "strap_mount_right": (0, -90)}   # (about X, about Y): wall face down
PLATES = [("plate_1_front_shell", ["front_shell"]),
          ("plate_2_rear_tray", ["rear_tray"]),
          ("plate_3_front_panel", ["front_panel"]),
          ("plate_4_small_parts", ["power_cap", "inflate_cap", "light_ring", "cap_washer_power", "cap_washer_inflate",
                                   "foot_left", "foot_right", "strap_mount_left", "strap_mount_right"])]
COLOURS = {"front_shell": (237, 234, 227), "rear_tray": (237, 234, 227), "front_panel": (246, 245, 242),
           "power_cap": (178, 184, 190), "inflate_cap": (47, 165, 138), "light_ring": (255, 217, 168),
           "cap_washer_power": (178, 184, 190), "cap_washer_inflate": (178, 184, 190),
           "foot_left": (178, 184, 190), "foot_right": (178, 184, 190),
           "strap_mount_left": (178, 184, 190), "strap_mount_right": (178, 184, 190)}
FILAMENT = {"front_shell": "off-white PLA/PETG", "rear_tray": "off-white PLA/PETG", "front_panel": "white PLA/PETG",
            "power_cap": "cool grey", "inflate_cap": "arc green", "light_ring": "translucent PETG",
            "cap_washer_power": "any", "cap_washer_inflate": "any", "foot_left": "grey (TPU grips best)",
            "foot_right": "grey (TPU grips best)", "strap_mount_left": "cool grey PETG",
            "strap_mount_right": "cool grey PETG"}


def print_pose(tm, pose):
    rx, ry = pose if isinstance(pose, tuple) else (pose, 0)
    t = tm.copy()
    t.apply_transform(trimesh.transformations.rotation_matrix(np.radians(rx), (1, 0, 0)))
    t.apply_transform(trimesh.transformations.rotation_matrix(np.radians(ry), (0, 1, 0)))
    t.apply_translation(-t.bounds[0])
    return t


def bed_contact(t):
    down = t.face_normals[:, 2] < -0.99
    return t.area_faces[down & (t.triangles_center[:, 2] < 0.05)].sum()


# parts whose print pose is chosen on purpose, not by "largest face down"
POSE_OVERRIDE = {"front_shell": "face down: only the rim touches the bed, walls build straight up; "
                                "on its top wall it would need supports inside"}


def overhangs(t, limit=0.72):
    """Faces in print pose that point down more steeply than 45 deg and are not on the bed.
    Returns (area mm2, list of (z height, area, x-y bounding box)) grouped by height."""
    n = t.face_normals
    c = t.triangles_center
    sel = (n[:, 2] < -limit) & (c[:, 2] > 0.2)
    groups = {}
    for i in np.nonzero(sel)[0]:
        key = round(float(c[i, 2]), 1)
        a, b = groups.get(key, (0.0, []))
        groups[key] = (a + t.area_faces[i], b + [c[i, :2]])
    rows = []
    for zk, (a, xy) in sorted(groups.items()):
        xy = np.array(xy)
        rows.append((zk, a, np.ptp(xy[:, 0]), np.ptp(xy[:, 1])))
    return t.area_faces[sel].sum(), rows


def layout_plate(meshes, names):
    placed = {}
    big = print_pose(meshes[names[0]], PRINT_POSE[names[0]])
    placed[names[0]] = big
    x0 = big.bounds[1][0] + GAP
    x, y, row_h = x0, 0.0, 0.0
    for n in names[1:]:
        t = print_pose(meshes[n], PRINT_POSE[n])
        w, d = t.bounds[1][0], t.bounds[1][1]
        if x + w > BED[0] - 2 * BED_MARGIN:
            x, y, row_h = x0, y + row_h + GAP, 0.0
        t.apply_translation((x, y, 0))
        placed[n] = t
        x += w + GAP
        row_h = max(row_h, d)
    lo = np.min([t.bounds[0] for t in placed.values()], axis=0)
    hi = np.max([t.bounds[1] for t in placed.values()], axis=0)
    shift = ((BED[0] - (hi[0] - lo[0])) / 2 - lo[0], (BED[1] - (hi[1] - lo[1])) / 2 - lo[1], 0)
    for t in placed.values():
        t.apply_translation(shift)
    for n, t in placed.items():
        lo, hi = t.bounds
        assert lo[0] >= BED_MARGIN and lo[1] >= BED_MARGIN and hi[0] <= BED[0] - BED_MARGIN \
            and hi[1] <= BED[1] - BED_MARGIN, f"{n} is closer than {BED_MARGIN:.0f} mm to the bed edge"
        best = 0.0
        for rx, ry in ((0, 0), (90, 0), (-90, 0), (180, 0), (0, 90), (0, -90)):
            u = meshes[n].copy()
            u.apply_transform(trimesh.transformations.euler_matrix(np.radians(rx), np.radians(ry), 0))
            u.apply_translation((0, 0, -u.bounds[0][2]))
            best = max(best, bed_contact(u))
        if n not in POSE_OVERRIDE:
            assert bed_contact(t) >= 0.99 * best, f"{n}: {bed_contact(t):.0f} mm2 on the bed, best pose has {best:.0f}"
    return placed


def write_rhino(meshes, refs, plates, strap):
    model = rhino3dm.File3dm()
    model.Settings.ModelUnitSystem = rhino3dm.UnitSystem.Millimeters

    def layer(name, rgb):
        lay = rhino3dm.Layer()
        lay.Name = name
        lay.Color = (*rgb, 255)
        return model.Layers.Add(lay)

    assembled = layer("ASSEMBLED", (60, 60, 60))
    reference = layer("REFERENCE - do not print", (178, 184, 190))
    strap_l = layer("REFERENCE - strap (20 mm webbing, not printed)", (52, 102, 214))

    def add(tm, name, idx, dx=0.0, rgb=None):
        attr = rhino3dm.ObjectAttributes()
        attr.LayerIndex = idx
        attr.Name = name
        if rgb:
            attr.ObjectColor = (*rgb, 255)
            attr.ColorSource = rhino3dm.ObjectColorSource.ColorFromObject
        model.Objects.AddMesh(to_rhino(tm, dx), attr)

    for name, tm in meshes.items():
        add(tm, f"{name} ({FILAMENT[name]})", assembled, rgb=COLOURS[name])
    for name, tm in refs.items():
        add(tm, name, reference)
    add(strap, "strap", strap_l, rgb=(52, 102, 214))
    x = 140.0
    for plate, placed in plates.items():
        idx = layer(f"PRINT - {plate}", (47, 165, 138))
        for name, t in placed.items():
            add(t, f"{name} (print, {FILAMENT[name]})", idx, dx=x, rgb=COLOURS[name])
        pl = rhino3dm.Polyline(5)
        for px, py in ((0, 0), (BED[0], 0), (BED[0], BED[1]), (0, BED[1]), (0, 0)):
            pl.Add(x + px, py, 0)
        attr = rhino3dm.ObjectAttributes()
        attr.LayerIndex = idx
        attr.Name = f"bed {BED[0]:.0f} x {BED[1]:.0f} mm"
        model.Objects.AddCurve(pl.ToPolylineCurve(), attr)
        x += BED[0] + 40
    model.Write(str(RHINO_FILE), 7)


def main():
    printed, refs = build()
    printed = {k: v.simplify(0.005) for k, v in printed.items()}
    meshes = {k: to_trimesh(v) for k, v in printed.items()}
    for name, tm in meshes.items():
        tm.export(OUT / f"{name}.stl")
        tm.export(OUT / f"{name}.3mf")
        lo, hi = tm.bounds
        print(f"{name:20s} {hi[0]-lo[0]:6.1f} x {hi[1]-lo[1]:5.1f} x {hi[2]-lo[2]:6.1f} mm  "
              f"watertight={tm.is_watertight}  vol={tm.volume/1000:.1f} cm3")
    ref_meshes = {k: to_trimesh(v) for k, v in {**refs, **outside_ref()}.items()}
    strap = strap_mesh()
    strap.export(OUT / "_ref_strap.stl")
    plates = {}
    for plate, names in PLATES:
        placed = layout_plate(meshes, names)
        plates[plate] = placed
        trimesh.Scene(dict(placed)).export(OUT / f"{plate}.3mf")
        print(f"{plate}: {', '.join(names)} -> fits {BED[0]:.0f} x {BED[1]:.0f} mm, each part on its widest face")
    print("\nOverhangs steeper than 45 deg, not on the bed (height above bed: area, extent x / y):")
    for n, tm in meshes.items():
        area, rows = overhangs(print_pose(tm, PRINT_POSE[n]))
        print(f"  {n:20s} {area:7.1f} mm2")
        for zk, a, ex, ey in rows:
            if a > 2.0:
                print(f"       z={zk:5.1f}  {a:7.1f} mm2   {ex:5.1f} x {ey:5.1f}")
    write_rhino(meshes, ref_meshes, plates, strap)
    print("wrote", RHINO_FILE.name)
    box_parts, _ = build(box_only=True)
    box_meshes = {**meshes, "rear_tray": to_trimesh(box_parts["rear_tray"].simplify(0.005))}
    box_meshes["rear_tray"].export(OUT / "rear_tray_box_only.stl")
    placed = layout_plate(box_meshes, dict(PLATES)["plate_2_rear_tray"])
    trimesh.Scene(dict(placed)).export(OUT / "plate_2_rear_tray_box_only.3mf")
    print(f"plate_2_rear_tray_box_only: watertight={box_meshes['rear_tray'].is_watertight}")
    problems = fit_report(printed, refs)
    print("\nFit report:", "no overlaps" if not problems else f"{len(problems)} overlap(s)")
    for v, a, b in problems:
        print(f"  {v:8.1f} mm3  {a}  x  {b}")
    for k, v in {**refs, **outside_ref()}.items():
        to_trimesh(v).export(OUT / f"_ref_{k}.stl")
    return meshes, problems


if __name__ == "__main__":
    main()
