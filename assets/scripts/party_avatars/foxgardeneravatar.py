"""Fox gardener (`fox-gardener`): the fox in the green cap.

`packages/ui/src/Avatar/assets/fox-gardener.webp` as a toy figure on the
gardeners' rig: a bright orange fox head with two big broad ears set wide,
cream inside with dark tips, and the green baseball cap with its pale
sprout emblem worn low between them, its peak forward and tipped up just
enough that the brows stay in view from the game camera. The face is a
fox's: a snout that stands well forward, orange along its bridge from the
forehead down to the dark nose and cream below, a small cream mask under
it that stays clear of the eyes, and on each cheek a cream tuft that
points down and out with an orange one above it. The body is the
gardeners': the cream shirt with its open collar, green bib overalls with
gold buckles and brown wellingtons, with orange paws out of the sleeves and
a bushy orange tail with a cream tip that sweeps out to the fox's left, so
it shows from the front as well as from behind.

The animal parts are the shared ones in `party_avatars/creature_parts.py`.
"""

import math

from mathutils import Vector

from party_avatars import creature_parts as C
from party_avatars import figure as F

PREFIX = "FoxGardenerAvatar_"
PORTRAIT = "fox-gardener"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Shirt": ("#f2e4c6", 0.8),
    "Collar": ("#fbf0d8", 0.8),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Fur": ("#f0812e", 0.8),  # the portrait's orange, between the squirrel's rust and carrot orange
    "Cream": ("#f7d9a8", 0.8),  # the portrait's warm cream: warmer than the shirt, so the face stands off it
    "EarLining": ("#f3cf9a", 0.8),  # a little deeper again, so the big ears do not outshine the face
    "Umber": ("#8a4f2e", 0.6),  # ear tips, brows, nose and mouth: the portrait's dark brown, lifted
    "Rosy": ("#f5976a", 0.6),
    "Cap": ("#379a50", 0.55),  # crown, peak and button: the portrait's cap is one green
    "Emblem": ("#e4f2a8", 0.55),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Ink": (C.INK, 0.35),
    "Glint": (C.GLINT, 0.35),
}

CAP_O = Vector((0.0, 0.0, 1.87))
CAP_TILT = 0.1  # worn low and nearly level
PEAK_RISE = 0.2  # the peak rises this much more than the cap, clear of the brows


def cap(fig, cloth, emblem):
    """The baseball cap: a round crown between the ears, a peak that rises
    forward and the sprout emblem (two pale leaves in a V on a short stem)
    on the front."""
    kit = fig.kit
    axis = Vector((0.0, -math.sin(CAP_TILT), math.cos(CAP_TILT)))
    frame = kit.frame_from(CAP_O, axis, (0.0, 1.0, 0.0))
    kit.lathe(fig.part("CapCrown", "HeadPivot"), cloth, frame,
              [(0.3, -0.08), (0.31, 0.06), (0.298, 0.16), (0.245, 0.25), (0.14, 0.31), (0.0, 0.33)], segments=20)
    kit.blob(fig.part("CapButton", "HeadPivot"), cloth, frame @ Vector((0.0, 0.0, 0.33)), 0.05, 0.05, 0.03, res=2)
    # the peak: a pillow that starts inside the crown and rises more than the cap
    rise = CAP_TILT + PEAK_RISE
    normal = Vector((0.0, -math.sin(rise), math.cos(rise)))
    peak_frame = kit.frame_from(frame @ Vector((0.0, 0.33, 0.1)), normal, (0.0, 1.0, 0.0))
    outline = [(-0.25, -0.16), (-0.27, 0.0), (-0.22, 0.14), (-0.1, 0.215), (0.0, 0.23), (0.1, 0.215), (0.22, 0.14),
               (0.27, 0.0), (0.25, -0.16), (0.0, -0.2)]
    kit.slab(fig.part("CapPeak", "HeadPivot"), cloth, peak_frame, outline, 0.055, segments=22)
    crown = kit.Surface(fig.part("CapCrown"))
    core = frame @ Vector((0.0, 0.0, 0.1))
    # the sprout: the leaves' lower ends meet on the top of the stem
    foot, lean, half = 0.19, 1.0, 0.062
    part = fig.part("CapEmblem", "HeadPivot")
    for sx in (-1.0, 1.0):
        kit.pad(part, emblem, crown,
                frame @ Vector((sx * half * 0.86 * math.sin(lean), 0.3, foot + half * 0.86 * math.cos(lean))), core,
                half, 0.036, 0.012, u_hint=(0.0, 0.0, 1.0), rim=0.008, segments=10, rings=(0.0, 0.7, 1.0),
                lift=(1.0, 0.8, None), rotate=sx * lean)
    kit.pad(part, emblem, crown, frame @ Vector((0.0, 0.3, foot - 0.028)), core, 0.04, 0.024, 0.012,
            u_hint=(0.0, 0.0, 1.0), rim=0.008, segments=8, rings=(0.0, 0.7, 1.0), lift=(1.0, 0.8, None))


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = F.HEAD_C

    F.overalls(fig, m["Shirt"], m["Overalls"], m["Pocket"], m["Brass"], m["Collar"])
    F.limbs(fig, m["Shirt"], m["Fur"], m["Overalls"], m["Boots"], m["BootSoles"])

    # the tail: a bushy plume out of the seat of the trousers, sweeping out
    # to the fox's left and up, with a cream tip
    def plume(t):
        return 0.075 + 0.105 * kit.smoothstep(0.0, 0.5, t) - 0.09 * kit.smoothstep(0.66, 1.0, t)

    C.tail(fig, [("Tail", m["Fur"], 0.72), ("TailTip", m["Cream"], 1.0)],
           [(0.0, -0.08, 0.74), (-0.07, -0.25, 0.68), (-0.24, -0.38, 0.72), (-0.38, -0.4, 0.93), (-0.4, -0.33, 1.22)],
           plume, samples=4, segments=10)

    # head: orange, with a small cream mask under the snout, clear of the eyes
    head = F.head(fig, m["Fur"])
    kit.decal(fig.part("Mask", "HeadPivot"), m["Cream"], head, c, (0.0, 0.74, -0.67), 0.6,
              harmonics=((2, 0.1, math.pi),), squash=(0.74, 1.3), rings=3, segments=24, lift=0.018, tuck=0.014,
              inner_segments=12)
    for name, sx in F.SIDES:
        # cheek fur: a cream tuft that points down and out, an orange one above it
        C.tuft(fig, f"Cheek_{name}", m["Cream"], c + Vector((sx * 0.3, 0.14, -0.17)),
               c + Vector((sx * 0.5, 0.1, -0.27)), 0.12, 0.036)
        C.tuft(fig, f"CheekTuft_{name}", m["Fur"], c + Vector((sx * 0.33, 0.07, -0.05)),
               c + Vector((sx * 0.525, 0.04, -0.1)), 0.13, 0.04)
        # big broad ears, splayed so they frame the cap
        C.pointed_ear(fig, name, m["Fur"], m["EarLining"], c + Vector((sx * 0.3, -0.03, 0.17)),
                      c + Vector((sx * 0.51, -0.07, 0.655)), 0.265, 0.055, face=(0.0, 1.0, 0.1), tip_mat=m["Umber"],
                      tip_from=0.75, flatten=0.42, inner=(0.72, 0.66), segments=12)

    # the snout stands well forward; its bridge is orange down to the nose
    muzzle_c = c + Vector((0.0, 0.36, -0.15))
    muzzle = C.muzzle(fig, m["Cream"], muzzle_c, rx=0.185, ry=(0.1, 0.19), rz=(0.135, 0.095), notch=0.0,
                      taper={"y": ("x", -0.16)}, ey=(1.0, 0.7))
    kit.decal(fig.part("Bridge", "HeadPivot"), m["Fur"], muzzle, muzzle_c, (0.0, 0.58, 1.0), 0.45,
              squash=(0.95, 1.0), rings=2, segments=14, lift=0.012, tuck=0.012, up=(0.0, 1.0, 0.0), shoulder=0.03)
    C.nose(fig, m["Umber"], fig.surface("Muzzle", "Bridge"), muzzle_c, size=(0.062, 0.05, (0.042, 0.048)),
           aim=(0.0, 1.0, 0.9))
    # the smile lies on the front of the snout, just under the nose
    C.mouth(fig, m["Umber"], muzzle, muzzle_c, width=0.04, z=0.025, dip=0.02, reach=0.19, lift=-0.004)
    C.face(fig, head, m["Ink"], m["Glint"], rosy=m["Rosy"], brow=m["Umber"])

    cap(fig, m["Cap"], m["Emblem"])
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
