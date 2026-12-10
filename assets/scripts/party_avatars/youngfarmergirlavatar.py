"""Young farmer girl (`young-farmer-girl`): the child with two bunches.

`packages/ui/src/Avatar/assets/young-farmer-girl.webp` as a toy figure: a
child's brown hair with a fringe swept to one side, two low bunches that
stick out below the ears from green ties, and a big white daisy clip in the
hair. Tan skin, the cream shirt with its open collar, green bib overalls
with gold buckles and brown wellingtons. No hat: the bunches and the daisy
are the silhouette.

A child on the shared rig: the pivots cannot move, so she is as tall as the
others without a hat and reads young by her proportions instead. The head
is bigger and sits lower on a slighter body, the limbs, hands and boots are
slimmer, and the face has bigger eyes set wider and lower, a small nose and
big blush.
"""

from mathutils import Vector

from party_avatars import figure as F
from party_avatars import hair_parts as H

PREFIX = "YoungFarmerGirlAvatar_"
PORTRAIT = "young-farmer-girl"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

# On-screen colour of a sunlit face and roughness, per material role
# (GAME_ART.md, "Avatar"): the gardener portraits' palette, with this
# portrait's tan skin, green hair ties and daisy.
COLOURS = {
    "Shirt": ("#f2e4c6", 0.8),
    "Collar": ("#fbf0d8", 0.8),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Skin": ("#e3a068", 0.55),
    "Rosy": ("#ef8058", 0.6),
    "Hair": ("#9c5630", 0.55),
    "HairTie": ("#55b76c", 0.55),
    "Petal": ("#fff1d6", 0.6),
    "FlowerCentre": ("#ffc21c", 0.45),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

# A child's build on the shared pivots.
HEAD_C = Vector((0.0, 0.0, 1.7))
HEAD = H.scaled_head(1.07)
TORSO = dict(F.TORSO, rx=0.254, ry=(0.178, 0.192))
WAIST = dict(F.WAIST, rx=0.272, ry=(0.203, 0.222))
ARM = dict(F.ARM, shoulder=0.104, elbow=0.092, wrist=0.085, hand=0.1)
LEG = dict(F.LEG, hip=0.138, knee=0.124, ankle=0.11)
BOOT = dict(F.BOOT, top=0.33, radius=0.13, rim=0.138, stretch=1.45, toe=0.045)


def bunch(fig, side, sx, hair, tie):
    """A low bunch: from a tie under the ear, out and down to a point."""
    kit = fig.kit
    root = Vector((sx * 0.53, -0.05, 1.545))
    H.ring(kit, fig.part(f"HairTie_{side}", "HeadPivot"), tie, H.turned(root, roll=sx * 0.85), 0.08, 0.052,
           segments=10, sides=6)
    part = fig.part(f"Bunch_{side}", "HeadPivot")
    kit.blob(part, hair, Vector((sx * 0.455, -0.05, 1.6)), 0.09, 0.09, 0.09, res=2)
    H.lobe(kit, part, hair, Vector((sx * 0.655, -0.06, 1.435)), 0.19, 0.13, 0.135, roll=sx * 0.8, res=3,
           taper={"x": ("z", -0.38 * sx)})
    H.lobe(kit, part, hair, Vector((sx * 0.765, -0.065, 1.32)), 0.1, 0.085, 0.085, roll=sx * 0.8, res=2,
           taper={"x": ("z", -0.5 * sx)})


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m

    F.overalls(fig, m["Shirt"], m["Overalls"], m["Pocket"], m["Brass"], m["Collar"], torso=TORSO, waist=WAIST)
    F.limbs(fig, m["Shirt"], m["Skin"], m["Overalls"], m["Boots"], m["BootSoles"], arm=ARM, leg=LEG, boot=BOOT)
    c = HEAD_C
    head = F.head(fig, m["Skin"], centre=c, shape=HEAD)
    H.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], brow=m["Hair"], centre=c,
           reach=HEAD["ry"][1] * 0.94, eye_x=0.215, eye_z=0.005, eye_size=(0.235, 0.156), glint_size=0.064,
           blush=(0.35, -0.14), blush_size=(0.115, 0.16), nose=0.04, nose_z=-0.078, ear_at=(0.468, 0.0, -0.06),
           smile_width=0.07, smile_z=-0.192, brow_points=((0.165, 0.212), (0.212, 0.215), (0.255, 0.194)))

    # hair: a cap, a fringe swept from a parting toward +X (the bigger tuft)
    # with a smaller one the other way, and a bunch below each ear
    hair = m["Hair"]
    H.cap(fig, hair, centre=c, rx=0.53, ry=(0.48, 0.425), rz=(0.36, 0.44))
    H.lobe(kit, fig.part("Fringe_R", "HeadPivot"), hair, c + Vector((0.13, 0.27, 0.315)), 0.3, 0.16, 0.1, roll=0.36,
           res=4)
    H.lobe(kit, fig.part("Fringe_L", "HeadPivot"), hair, c + Vector((-0.27, 0.25, 0.3)), 0.17, 0.15, 0.09,
           roll=-0.62)
    for side, sx in F.SIDES:
        kit.blob(fig.part(f"HairSide_{side}", "HeadPivot"), hair, c + Vector((sx * 0.42, 0.08, 0.17)), 0.11, 0.15,
                 0.13, res=3)
        # the back hair, gathered down to each bunch
        H.lobe(kit, fig.part(f"HairBack_{side}", "HeadPivot"), hair, c + Vector((sx * 0.28, -0.38, -0.1)), 0.25,
               0.2, 0.27, roll=sx * -0.4)
        bunch(fig, side, sx, hair, m["HairTie"])

    # the daisy clip, on the bigger tuft
    surface = fig.surface("Hair", "Fringe_R")
    hit, normal = H.round_head(surface, c + Vector((0.0, 0.0, 0.05)), 42, 43)
    # ... turned a little up and forward, toward the game camera
    H.flower(kit, fig.part("Daisy", "HeadPivot"), m["Petal"], fig.part("DaisyCentre", "HeadPivot"),
             m["FlowerCentre"],
             H.surface_frame(hit, normal + Vector((0.0, 0.25, 0.25)), (0.0, 0.0, 1.0), lift=0.045, spin=0.3), 0.165,
             petals=6, thickness=0.085, eye=0.36)

    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
