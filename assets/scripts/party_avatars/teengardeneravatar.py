"""Teen gardener (`teen-gardener`): the teenager in a backwards cap.

`packages/ui/src/Avatar/assets/teen-gardener.webp` as a toy figure: a green
baseball cap worn backwards and pushed back, its darker peak turned well
round to the figure's right so it juts out past that ear from the front,
the half-moon gap over its strap and gold clasp at the front with hair
showing through, and messy brown hair sticking out under it over the
forehead and, in pointed flicks, past the ear on the side away from the
peak. A yellow T-shirt with an open collar, green bib overalls with gold
buckles and brown wellingtons. The cap is the silhouette: from the game
camera its dome, the peak out to one side behind and the gap in front say
"backwards".

The only gardener in short sleeves: a yellow sleeve to above the elbow over
a bare arm.
"""

import math

from mathutils import Matrix, Vector

from party_avatars import figure as F
from party_avatars import hair_parts as H

PREFIX = "TeenGardenerAvatar_"
PORTRAIT = "teen-gardener"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

# On-screen colour of a sunlit face and roughness, per material role
# (GAME_ART.md, "Avatar"): the gardener portraits' palette, with this
# portrait's yellow shirt and its cap, a yellower green than the overalls
# with a darker peak and strap, and brows a shade darker than the hair.
COLOURS = {
    "Shirt": ("#f8cd45", 0.8),
    "Collar": ("#fcdc6e", 0.8),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Skin": ("#f9be82", 0.55),
    "Rosy": ("#f5976a", 0.6),
    "Hair": ("#9c5630", 0.55),
    "Brow": ("#8a4a2a", 0.55),
    "Cap": ("#5cb548", 0.6),
    "CapPeak": ("#3f9a44", 0.6),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

# The cap: pushed back and turned, so the peak juts out past the figure's
# right ear (+X), as on the portrait. Its front turns less than the peak
# does, to keep the gap and the strap over the forehead.
CAP_O = F.HEAD_C + Vector((0.0, -0.05, 0.15))
CAP_TILT, CAP_YAW = 0.38, 0.88
CAP_LEAN = 0.14  # how much of the tilt is toward the peak; the rest is straight back
CAP_FRONT = 30.0  # the middle of the gap, degrees round the cap from its own front (toward the face)
SLEEVE = 0.15  # how far below the shoulder the sleeve's cuff is


def arms(fig, sleeve, skin):
    """`Figure.arm` in a T-shirt: a bare arm with a short sleeve over the
    shoulder ball (both under the shoulder pivot)."""
    kit, a = fig.kit, F.ARM
    for side, _ in F.SIDES:
        fig.arm(side, skin, skin)
        top = fig.pivot(f"ArmPivot_{side}").translation
        kit.capsule(fig.part(f"Sleeve_{side}", f"ArmPivot_{side}"), sleeve, top, a["shoulder"] + 0.012,
                    top + Vector((0.0, 0.0, -SLEEVE)), a["shoulder"] + 0.01, segments=a["segments"], arc=3)


def flick(kit, part, mat, origin, sx, length, roll, yaw):
    """A tuft of hair sticking out to one side (`sx`) and down by `roll`,
    turned back by `yaw`, narrowing to a soft point at its outer end."""
    def pointed(local, d):
        f = 1.0 - 0.7 * sx * d.x
        return (local.x, local.y * (0.55 + 0.45 * f), local.z * f)

    H.lobe(kit, part, mat, origin, length, length * 0.78, length * 0.62, roll=sx * roll, yaw=sx * yaw,
           res=3 if length > 0.16 else 2, deform=pointed)


def half_moon(angle):
    """Outline factor for `kit.pad`: an ellipse with its lower third cut
    off straight (angle 0 = up)."""
    c = math.cos(angle)
    return 1.0 if c > -0.3 else min(1.0, 0.3 / -c)


def cap(fig, m):
    """The backwards cap. Returns its frame (local +Y is the cap's own
    front; the peak is at -Y)."""
    kit = fig.kit
    frame = H.turned(CAP_O, pitch=CAP_TILT - CAP_LEAN) @ H.turned((0.0, 0.0, 0.0), pitch=CAP_LEAN, yaw=CAP_YAW)
    up = frame.to_3x3() @ Vector((0.0, 0.0, 1.0))
    dome = fig.part("Cap", "HeadPivot")
    kit.blob(dome, m["Cap"], None, 0.49, (0.49, 0.44), (0.09, 0.42), res=5, frame=frame, ez=(0.7, 0.85))
    surface = kit.Surface(dome)
    kit.blob(fig.part("CapButton", "HeadPivot"), m["CapPeak"], None, 0.07, 0.07, 0.04, res=2,
             frame=frame @ Matrix.Translation(Vector((0.0, 0.0, 0.415))))
    # the peak: a long tongue out of the back of the dome, sticking out
    # sideways more than it hangs
    peak = frame @ Matrix.Translation(Vector((0.0, -0.47, 0.0))) @ Matrix.Rotation(0.1, 4, "X")
    outline = [(0.36, 0.14), (0.36, -0.12), (0.27, -0.3), (0.0, -0.38), (-0.27, -0.3), (-0.36, -0.12),
               (-0.36, 0.14), (-0.18, 0.2), (0.0, 0.22), (0.18, 0.2)]
    kit.slab(fig.part("CapPeak", "HeadPivot"), m["CapPeak"], peak, outline, 0.07, segments=20, rings=(0.6, 0.9))

    # the half-moon gap at the front, hair showing through it, over the
    # strap along the edge and its gold clasp
    core = frame @ Vector((0.0, 0.0, 0.05))

    def front(azimuth, height):
        a = math.radians(azimuth + CAP_FRONT)
        return frame @ Vector((0.4 * math.sin(a), 0.4 * math.cos(a), height))

    kit.pad(fig.part("CapGap", "HeadPivot"), m["Hair"], surface, front(0, 0.15), core, 0.12, 0.22, 0.016, u_hint=up,
            rim=0.012, segments=18, outline=half_moon)
    points = [surface.project(core, front(azimuth, 0.075))[0] for azimuth in (-58, -35, -12, 12, 35, 58)]
    fig.strip("CapStrap", m["CapPeak"], surface, points, 0.085, 0.05, segments=6, sink=0.2, pivot="HeadPivot")
    at, out = surface.project(core, front(0, 0.075))
    hit, normal = kit.Surface(fig.part("CapStrap")).nearest(at + out * 0.2)
    kit.blob(fig.part("CapClasp", "HeadPivot"), m["Brass"], None, 0.062, 0.052, 0.026, res=2, ex=0.5, ey=0.5,
             frame=H.surface_frame(hit, normal, frame.to_3x3() @ Vector((1.0, 0.0, 0.0)), lift=0.008))
    return frame


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m

    F.overalls(fig, m["Shirt"], m["Overalls"], m["Pocket"], m["Brass"], m["Collar"])
    arms(fig, m["Shirt"], m["Skin"])
    for side, _ in F.SIDES:
        fig.leg(side, m["Overalls"])
        fig.wellington(side, m["Boots"], m["BootSoles"])
    head = F.head(fig, m["Skin"])
    # the brows lower than the gardeners' and a darker brown than the hair,
    # so they stay apart from the fringe just above them
    H.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], brow=m["Brow"],
           brow_points=((0.15, 0.17), (0.205, 0.174), (0.255, 0.15)))

    # hair: a cap of it low round the back of the head, under the cap, and
    # messy tufts sticking out over the forehead and past the ears
    c = F.HEAD_C
    hair = m["Hair"]
    kit.blob(fig.part("Hair", "HeadPivot"), hair, c + Vector((0.0, -0.1, -0.06)), 0.5, (0.4, 0.27), (0.31, 0.3),
             res=4, ex=0.92, ey=0.92, ez=0.92)
    fringe = fig.part("Fringe", "HeadPivot")
    for x, y, z, rx, roll, point in ((-0.03, 0.285, 0.288, 0.19, -0.25, 0.3), (0.21, 0.265, 0.278, 0.16, 0.55, -0.4),
                                     (-0.25, 0.255, 0.258, 0.15, -0.7, 0.4)):
        H.lobe(kit, fringe, hair, c + Vector((x, y, z)), rx, 0.14, 0.076, roll=roll, taper={"x": ("z", point)})
    # most of it on the figure's left, away from the peak: three pointed
    # flicks past the ear; on the right a tuft at the temple and one behind
    # the ear, which shows under the peak
    # (x, y, z from the head's centre, length, roll, yaw)
    for side, sx, flicks in (("L", -1.0, ((0.46, 0.1, 0.14, 0.17, 0.5, -0.35), (0.5, -0.04, 0.01, 0.135, 0.5, 0.0),
                                          (0.44, -0.19, -0.15, 0.125, 0.95, 0.5))),
                             ("R", 1.0, ((0.45, 0.11, 0.14, 0.15, 0.55, -0.35),
                                         (0.44, -0.17, -0.1, 0.115, 1.05, 0.5)))):
        tufts = fig.part(f"HairTuft_{side}", "HeadPivot")
        for x, y, z, length, roll, yaw in flicks:
            flick(kit, tufts, hair, c + Vector((sx * x, y, z)), sx, length, roll, yaw)

    cap(fig, m)
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
