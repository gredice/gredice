"""Creature avatars: the parts the furry gardeners share.

The animal portraits (`fox-gardener`, `garden-cat`, `rabbit`, `hedgehog`)
are anthropomorphic toys on the gardeners' two-legged rig
(`party_avatars/figure.py`), so they keep its proportions, pivots and limb
builders. This module adds what an animal needs on top of them, in the
terms of the game's own animals (`party_animals/cat.py`, `rabbit.py`,
`hedgehog.py`, `dog.py`), so a cat avatar reads as the same species as the
garden's cat:

- `fur_body`: one pear-shaped mass for an animal with no clothes, and
  `belly`, the light patch down its front.
- `paw_limbs`: fur arms with mitten paws and fur legs that stand on closed
  paw feet (the feet turn with the knee pivots, like the boots).
- `face`: the avatars' eyes, blush and brows (`figure.face` without the
  human nose, ears and smile).
- `muzzle`, `nose`, `mouth`: the animals' two-puff muzzle, a nose on its
  top front and a mouth laid on its front face just under the nose, so the
  mouth is on the form the game camera sees and not under it. The mouths
  are the portraits' dark brown (each module's `Umber` or `Mouth`): ink
  violet on pale fur reads as a goatee.
- `pointed_ear`: the cat's rounded-triangle ear with a lining, and an
  optional tip in another colour (the fox).
- `tuft`: a flat pointed lock of fur out of the head (the fox's cheeks).
- `leaf_ear`: the rabbit's tall leaf ear, a pillow with a lining that
  follows its outline.
- `tail`: one smooth tail from inside the body, cut where its colour
  changes on a shared ring (a fox's tip, a tabby's rings).

Everything is authored in the rest pose (Blender world, +Z up, the figure
faces +Y, feet on z = 0), like `figure.py`.
"""

import math

from mathutils import Matrix, Vector

from party_avatars import figure as F

# The animals' shared roles (GAME_ART.md, "Animals"): on-screen colours.
CREAM = "#f2e0c0"
PINK = "#f59a92"
INK = "#5c4590"
GLINT = "#fff4dc"

# A bare animal's body: one pear, as tall as the gardeners' shirt and
# trousers together, widest at the hips and wide enough at the shoulder
# pivots to hold the arm balls.
BODY_C = Vector((0.0, 0.0, 0.9))
BODY = dict(rx=0.29, ry=(0.215, 0.24), rz=(0.36, 0.46), ex=0.9, ey=0.92, ez=(0.72, 0.86), res=6,
            taper={"z": ("x", -0.08)})
# Legs that end in a paw: the shin's ball goes down into the paw.
PAW_LEG = dict(F.LEG, ankle_z=0.135)
PAW = dict(rx=0.138, ry=(0.14, 0.215), rz=(0.082, 0.1), forward=0.05)


# ------------------------------------------------------------------ body
def fur_body(fig, fur, node="Body", centre=BODY_C, shape=None):
    """The bare body. Returns its surface."""
    kit = fig.kit
    kit.blob(fig.part(node, "BodyPivot"), fur, centre, **(shape or BODY))
    return kit.Surface(fig.part(node))


def belly(fig, mat, body, node="Belly", core=BODY_C, direction=(0.0, 1.0, -0.06), radius=0.6, squash=(1.5, 1.0),
          harmonics=(), segments=22, lift=0.018):
    """A light patch down the front of the body: `radius` (radians, seen
    from `core`) across and `squash[0]` times that from top to bottom."""
    fig.kit.decal(fig.part(node, "BodyPivot"), mat, body, core, direction, radius, harmonics=harmonics,
                  squash=squash, rings=3, segments=segments, lift=lift, tuck=0.014, inner_segments=segments // 2)


def paw_limbs(fig, fur, paw, arm=None, leg=None, foot=None, foot_res=4, arm_fur=None):
    """Fur arms with mitten paws; fur legs on closed paw feet (`Foot_L`,
    `Foot_R`, under the knee pivots) whose soles stand on z = 0. `arm_fur`
    is the arms' colour where it is not the legs' (the hedgehog's coat)."""
    kit, g, f = fig.kit, leg or PAW_LEG, foot or PAW
    for name, _ in F.SIDES:
        fig.arm(name, arm_fur or fur, paw, arm=arm)
        fig.leg(name, fur, leg=g)
        knee = fig.pivot(f"KneePivot_{name}").translation
        kit.blob(fig.part(f"Foot_{name}", f"KneePivot_{name}"), paw,
                 Vector((knee.x, f["forward"], f["rz"][0])), f["rx"], f["ry"], f["rz"], res=foot_res, ex=0.9, ey=0.9,
                 ez=(0.6, 0.95), taper={"y": ("x", 0.1)})


def paw_joints(body="Body"):
    """The joints of a figure built with `fur_body` and `paw_limbs`."""
    joints = F.standard_joints(dict(torso=body), boots=False)
    return joints + [("Foot_L", "Shin_L"), ("Foot_R", "Shin_R")]


# ------------------------------------------------------------------ face
def face(fig, surface, ink, glint, rosy=None, brow=None, centre=F.HEAD_C, reach=None, eye_x=0.2, eye_z=0.025,
         eye_size=(0.21, 0.14), glint_size=0.058, blush_at=(0.33, -0.125), blush_size=(0.105, 0.15),
         blush_surface=None, brow_z=0.0):
    """`figure.face` for an animal: the wide-set oval eyes with a glint at
    the viewer's upper left, the blush (`rosy` None for none; on
    `blush_surface` where a marking covers the cheek) and the short brows
    (`brow` None for none). The nose, ears and mouth are the animal's."""
    kit = fig.kit

    def at(x, z):
        return F.on_face(x, z, centre, reach)

    for name, sx in F.SIDES:
        kit.eye(fig.part(f"Eye_{name}", "HeadPivot"), fig.part(f"EyeGlint_{name}", "HeadPivot"), surface,
                centre + Vector((sx * 0.05, 0.0, 0.0)), at(sx * eye_x, centre.z + eye_z), eye_size[0], eye_size[1],
                ink, glint, glint_size=glint_size, glint_dir=(1.0, 0.0, 0.0), dome=0.022, segments=16,
                glint_segments=9, glint_raise=0.2, glint_side=0.14)
        if rosy is not None:
            kit.blush(fig.part(f"Blush_{name}", "HeadPivot"), rosy, blush_surface or surface, centre,
                      at(sx * blush_at[0], centre.z + blush_at[1]), blush_size[0], blush_size[1], segments=12)
        if brow is not None:
            points = [surface.project(centre, at(sx * x, centre.z + brow_z + z))[0]
                      for x, z in ((0.15, 0.198), (0.205, 0.2), (0.255, 0.176))]
            fig.strip(f"Brow_{name}", brow, surface, points, 0.046, 0.036, segments=6, pivot="HeadPivot")


def muzzle(fig, mat, centre, rx=0.17, ry=(0.1, 0.11), rz=(0.1, 0.09), notch=0.03, res=4, taper=None,
           node="Muzzle", ey=1.0):
    """The animals' muzzle: one soft puff on the lower face, with a notch
    under the nose that splits it into two cheek puffs (`notch` 0 for a
    plain snout; `ey` under 1 squares its front off, so a mouth lies on a
    face that looks forward). Returns its surface."""
    kit = fig.kit

    def two_puffs(p, d):
        if p.z < 0 and notch:
            p.z += notch * math.exp(-(p.x / 0.045) ** 2) * (-p.z / rz[0])
        return p

    kit.blob(fig.part(node, "HeadPivot"), mat, centre, rx, ry, rz, ex=0.9, ey=ey, ez=0.9, res=res, taper=taper,
             deform=two_puffs)
    return kit.Surface(fig.part(node))


def nose(fig, mat, surface, core, size=(0.06, 0.045, (0.04, 0.05)), aim=(0.0, 1.0, 0.75), taper=0.4, sink=0.0,
         node="Nose"):
    """A nose on the muzzle where the ray from `core` along `aim` leaves
    it: a soft inverted triangle (`taper` 0 for a round button)."""
    kit = fig.kit
    tip, normal = surface.project(core, Vector(core) + Vector(aim))
    kit.blob(fig.part(node, "HeadPivot"), mat, tip - normal * sink, *size, res=3,
             taper={"z": ("x", taper)} if taper else None)
    return tip


def mouth(fig, ink, surface, core, width=0.06, z=-0.03, dip=0.03, reach=0.1, shape="smile", node="Smile",
          lift=0.006):
    """A mouth in the material `ink` on the muzzle, `z` above the muzzle's
    centre and `width` to each side on the plane `reach` in front of it (the
    muzzle's front radius; a smaller `reach` spreads the stroke round the
    sides): a small smile, or a "w" (two arcs that meet under the nose).
    Keep it on the muzzle's front face, just under the nose: lower down it
    hangs off the muzzle from the game camera and reads as a goatee. The
    stroke is 0.03 game units thick, so a "w" narrower than about 0.09 a
    side closes up into a blob; the avatars use the smile. `lift` below 0
    beds the stroke into a snout that is seen from the side."""
    kit = fig.kit
    if shape == "w":
        marks = ((-1.0, 0.0), (-0.72, -0.8), (-0.4, -1.0), (0.0, -0.1), (0.4, -1.0), (0.72, -0.8), (1.0, 0.0))
    else:
        marks = tuple((t, -(1.0 - t * t)) for t in (-1.0, -0.55, 0.0, 0.55, 1.0))
    points = [surface.project(core, Vector(core) + Vector((t * width, reach, z + dip * d)))[0] for t, d in marks]
    kit.smile(fig.part(node, "HeadPivot"), ink, surface, points, F.SMILE_R, lift=lift, segments=F.SMILE_SEGMENTS)


# ------------------------------------------------------------------ ears
def pointed_ear(fig, side, fur, lining, base, tip, base_radius, tip_radius, face=(0.0, 1.0, 0.15), tip_mat=None,
                tip_from=0.6, flatten=0.55, inner=(0.62, 0.62), segments=14):
    """A tall rounded-triangle ear (`kit.cone_ear`) on `Ear_<side>` with
    its lining on `EarLining_<side>`, the lined face toward `face`.

    With `tip_mat` the ear above `tip_from` of its length is that colour, on
    `EarTip_<side>`: the two parts share the ring where they meet, so the
    colour edge is one clean line round the ear.
    """
    kit = fig.kit
    base, tip = Vector(base), Vector(tip)
    axis = tip - base
    length = axis.length
    axis.normalize()
    f = Vector(face) - axis * Vector(face).dot(axis)
    f.normalize()
    side_axis = axis.cross(f).normalized()
    # the ear itself: the tangent hull of a ball in the head and a round tip
    profile = kit.capsule_profile(base_radius, tip_radius, length, 3, 3)
    frame = kit.frame_from(base, axis, side_axis)
    ear = fig.part(f"Ear_{side}", "HeadPivot")
    if tip_mat is None:
        kit.lathe(ear, fur, frame, profile, segments, scale_xy=(flatten, 1.0))
    else:
        cut = min(range(4, 7), key=lambda k: abs(profile[k][1] - length * tip_from))
        kit.lathe(ear, fur, frame, profile[:cut + 1], segments, scale_xy=(flatten, 1.0))
        kit.lathe(fig.part(f"EarTip_{side}", "HeadPivot"), tip_mat, frame, profile[cut:], segments,
                  scale_xy=(flatten, 1.0))
    # the lining: the same cone, smaller and much flatter, on the lined face
    scale_r, scale_len = inner
    ib = base + axis * (length * 0.12) + f * (base_radius * flatten * 0.6)
    it = ib + axis * (length * scale_len) + f * (tip_radius * flatten * 0.2)
    kit.capsule(fig.part(f"EarLining_{side}", "HeadPivot"), lining, ib, base_radius * scale_r, it,
                tip_radius * scale_r, segments=segments - 4, arc=2, mid=1, y_hint=side_axis,
                section=(flatten * 0.42, 1.0))


def tuft(fig, node, mat, base, tip, base_radius, tip_radius, face=(0.0, 1.0, 0.0), flatten=0.7, segments=8,
         pivot="HeadPivot"):
    """A pointed lock of fur: the tangent hull of a ball at `base` (inside
    the head) and a round tip, flattened to `flatten` toward `face`. Keep
    `tip_radius` at 0.03 or more, so the point stays 0.03 game units
    across."""
    kit = fig.kit
    base, tip = Vector(base), Vector(tip)
    axis = (tip - base).normalized()
    f = Vector(face) - axis * Vector(face).dot(axis)
    f.normalize()
    kit.capsule(fig.part(node, pivot), mat, base, base_radius, tip, tip_radius, segments=segments, arc=2, mid=1,
                y_hint=axis.cross(f).normalized(), section=(flatten, 1.0))


def leaf_ear(fig, side, fur, lining, base, axis, face, length, width, thickness, k=0.12, inner=(0.74, 0.58),
             segments=20, lining_segments=14):
    """A tall leaf ear (the garden rabbit's `bunny_ear`) on `Ear_<side>`
    with its lining on `EarLining_<side>`.

    The ear is a pillow from `base` (buried in the head) along `axis`,
    `length` long and `width` wide, a little wider toward the tip (`k`), its
    flat face toward `face`. The lining is a pad on that face with the same
    outline scaled by `inner` (length, width), its rim rolled under the ear's
    surface.
    """
    kit = fig.kit
    ru, rv = length / 2, width / 2
    u = Vector(axis).normalized()
    n = Vector(face) - u * Vector(face).dot(u)
    n.normalize()
    v = n.cross(u).normalized()
    o = Vector(base) + u * (ru * (1 - k))
    frame = Matrix(((u.x, v.x, n.x, o.x), (u.y, v.y, n.y, o.y), (u.z, v.z, n.z, o.z), (0.0, 0.0, 0.0, 1.0)))

    def g(a):
        return 1.0 + k * math.cos(a)

    outline = [(ru * math.cos(a) * g(a), rv * math.sin(a) * g(a)) for a in (2 * math.pi * i / 32 for i in range(32))]
    ear = fig.part(f"Ear_{side}", "HeadPivot")
    kit.slab(ear, fur, frame, outline, thickness, segments=segments, rings=(0.55, 0.88), cap=2.4)
    centre = o + u * (ru * 0.1)
    kit.pad(fig.part(f"EarLining_{side}", "HeadPivot"), lining, kit.Surface(ear), centre, centre + n * 0.4,
            ru * inner[0], rv * inner[1], 0.012, u_hint=u, rim=0.012, rings=(0.0, 0.6, 0.9, 1.0),
            lift=(1.0, 0.9, 0.45, None), segments=lining_segments, outline=g, project="parallel")


# ------------------------------------------------------------------ tail
def tail(fig, slices, controls, radius, samples=4, segments=10, pivot="BodyPivot"):
    """One smooth tail through `controls` (the first inside the body), cut
    into `slices`: (node, material, fraction of the tail where it ends), the
    last ending at 1. `radius(t)` is the radius at fraction t.

    All slices share one set of rings, so two colours meet on one circle
    with no gap and no coincident shells. The tail hangs from the body and
    no code bends it, so the slices need no joint balls.
    """
    kit = fig.kit
    curve, _ = kit.catmull_rom([Vector(p) for p in controls], samples)
    n = len(curve) - 1
    radii = [radius(i / n) for i in range(n + 1)]
    tangents = [(curve[min(n, i + 1)] - curve[max(0, i - 1)]).normalized() for i in range(n + 1)]
    normals = kit._transport_normals(curve, tangents, (0.0, 0.0, 1.0))
    a = 0
    for k, (node, material, end) in enumerate(slices):
        last = k == len(slices) - 1
        b = n if last else max(a + 1, min(n - 1, round(end * n)))
        kit._sweep(fig.part(node, pivot), material, curve[a:b + 1], tangents[a:b + 1], normals[a:b + 1],
                   radii[a:b + 1], segments, 3, cap_start=False, cap_end=last)
        a = b
    return curve
