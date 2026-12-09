"""Parts the two garden robots share: the garden robot and the wooden robot.

Both are toy robots on the shared rig of `party_avatars/figure.py`: a big
helmet head with a face plate, a disc on each ear, a sprout on the crown,
shoulder pads, and limbs whose bare joints (upper arm and thigh, with a
ball at the elbow and the knee) show between the shells. This module holds
what both use: the face laid on a plate (eyes, smile, brows and cheeks in
any material, so a visor can glow), plates, discs, flat-sided bolts and
studs, plank strips, the sprout and its leaves, cushions of moss, the neck
collar, the shoulder pads, the wind-up key in the back, and the limbs with
their joints and block feet.
"""

import math

from mathutils import Vector

from party_avatars import figure as F


# ------------------------------------------------------------------ face
def face(fig, surface, centre, reach, eye, glint, smile, eye_x=0.2, eye_z=0.03, eye_size=(0.2, 0.13),
         glint_size=0.055, dome=0.022, smile_width=0.065, smile_z=-0.17, smile_dip=0.032, smile_r=F.SMILE_R,
         brow=None, brow_points=((0.15, 0.198), (0.205, 0.2), (0.255, 0.176)), brow_width=0.046, cheek=None,
         cheek_at=(0.3, -0.12), cheek_size=(0.1, 0.14)):
    """The face kit laid on a face plate: oval eyes with a glint at the
    viewer's upper left, a small smile, and optional brows and cheeks.

    `surface` is the plate (a visor, a wooden face panel); every feature is
    cast onto it from `centre`, so keep them inside its outline. Offsets are
    from `centre`, on the plane `reach` in front of it.
    """
    kit = fig.kit

    def at(x, z):
        return F.on_face(x, centre.z + z, centre, reach)

    for name, sx in F.SIDES:
        kit.eye(fig.part(f"Eye_{name}", "HeadPivot"), fig.part(f"EyeGlint_{name}", "HeadPivot"), surface,
                centre + Vector((sx * 0.05, 0.0, 0.0)), at(sx * eye_x, eye_z), eye_size[0], eye_size[1], eye, glint,
                glint_size=glint_size, glint_dir=(1.0, 0.0, 0.0), dome=dome, segments=16, glint_segments=9,
                glint_raise=0.2, glint_side=0.14)
        if cheek is not None:
            kit.blush(fig.part(f"Blush_{name}", "HeadPivot"), cheek, surface, centre,
                      at(sx * cheek_at[0], cheek_at[1]), cheek_size[0], cheek_size[1], segments=12)
        if brow is not None:
            points = [surface.project(centre, at(sx * x, z))[0] for x, z in brow_points]
            fig.strip(f"Brow_{name}", brow, surface, points, brow_width, 0.036, segments=6, pivot="HeadPivot")
    points = [surface.project(centre, at(t * smile_width, smile_z - smile_dip * (1.0 - t * t)))[0]
              for t in (-1.0, -0.55, 0.0, 0.55, 1.0)]
    kit.smile(fig.part("Smile", "HeadPivot"), smile, surface, points, smile_r, segments=F.SMILE_SEGMENTS)


def plate(fig, node, mat, surface, centre, core, half_height, half_width, height=0.02, power=4.0, segments=28,
          u_hint=(0.0, 0.0, 1.0), rim=0.014, pivot="HeadPivot"):
    """A rounded-rectangle panel standing `height` proud of a body, its
    edge rolled under: a visor, a face panel, a cap, a chest plate.
    `half_height` is along `u_hint` (up for a panel on a side, forward for
    one on a crown). Returns the panel's own surface, for details on it."""
    kit = fig.kit
    kit.pad(fig.part(node, pivot), mat, surface, centre, core, half_height, half_width, height, u_hint=u_hint,
            rim=rim, segments=segments, rings=(0.0, 0.5, 0.86, 0.95, 1.0), lift=(1.0, 1.0, 0.95, 0.55, None),
            outline=F.superellipse(power))
    return kit.Surface(fig.part(node))


# ------------------------------------------------------------------ discs
def disc(fig, node, mat, centre, axis, radius, depth, segments=16, inset=0.06, bevel=0.028, pivot="HeadPivot"):
    """A puck with a rounded rim standing `depth` out of a surface along
    `axis`, its open back `inset` inside: an ear disc, a hub, a bolt head.
    Eight `segments` make the octagonal bolt of a wooden toy."""
    kit = fig.kit
    r = radius
    profile = [(r - bevel * 0.4, -inset), (r, min(0.0, depth - bevel * 1.6)), (r, depth - bevel),
               (r - bevel * 0.3, depth - bevel * 0.3), (r - bevel, depth), (0.0, depth)]
    kit.lathe(fig.part(node, pivot), mat, kit.frame_from(Vector(centre), axis, (0.0, 0.0, 1.0)), profile, segments)


def stud(fig, node, mat, surface, core, target, radius, pivot="BodyPivot", proud=0.5):
    """A round stud half sunk into a surface, where the ray from `core`
    through `target` meets it: a rivet, a button, a lamp."""
    kit = fig.kit
    hit, normal = surface.project(core, target)
    depth = radius * 0.55
    kit.blob(fig.part(node, pivot), mat, None, radius, radius, depth, res=2,
             frame=kit.frame_from(hit + normal * (depth * (proud - 0.5)), normal, (0.0, 0.0, 1.0)))


def bolt(fig, node, mat, centre, axis, radius, depth, sides=6, inset=0.05, bevel=0.022, corner=0.1,
         pivot="HeadPivot"):
    """A flat-sided bolt head standing `depth` out of a surface along
    `axis`, its open back `inset` inside: the nut on a wooden toy's ear.

    `radius` is to the corners, which lie level with the centre, so a
    six-sided bolt has a flat on top. Every corner is a narrow face of its
    own (`corner` radians to each side) and the top has a chamfer, so the
    flats stay flat and the edges stay crisp under smooth shading.
    """
    kit = fig.kit
    step = 2 * math.pi / sides
    reach = math.cos(step / 2) / math.cos(step / 2 - corner)  # a point on the flat, `corner` from the corner
    verts, faces, rings = [], [], []
    for r, z in ((radius, -inset), (radius, depth - bevel), (radius - bevel, depth)):
        ring = []
        for k in range(sides):
            for sign in (-1.0, 1.0):
                a = k * step + sign * corner
                ring.append(len(verts))
                verts.append(Vector((r * reach * math.cos(a), r * reach * math.sin(a), z)))
        rings.append(ring)
    count = 2 * sides
    for lower, upper in zip(rings, rings[1:]):
        faces.extend([lower[j], lower[(j + 1) % count], upper[(j + 1) % count], upper[j]] for j in range(count))
    top = len(verts)
    verts.append(Vector((0.0, 0.0, depth)))
    faces.extend([rings[-1][j], rings[-1][(j + 1) % count], top] for j in range(count))
    frame = kit.frame_from(Vector(centre), axis, (0.0, 0.0, 1.0))
    fig.part(node, pivot).add([frame @ v for v in verts], faces, mat)


def plank(fig, node, mat, surface, core, start, end, steps=8, width=0.058, proud=0.015, pivot="HeadPivot"):
    """A raised plank strip on a block, where the fan of rays from `core`
    between the directions `start` and `end` meets the surface: the edge of
    a plate, so a smooth block reads as built from planks. It is `width`
    across and stands `proud` of the block."""
    start, end = Vector(start).normalized(), Vector(end).normalized()
    core = Vector(core)
    points = [surface.project(core, core + start.slerp(end, i / steps))[0] for i in range(steps + 1)]
    fig.strip(node, mat, surface, points, width, proud * 2.0, segments=6, sink=0.5, samples=1, pivot=pivot)


# ------------------------------------------------------------------ plants
def leaf(kit, part, mat, root, tip, face, width, thickness, res=3, point=0.55, belly=0.0):
    """A soft leaf from `root` to `tip`, its flat face toward `face`: widest
    a third of the way along and narrowing to the tip. `belly` bows the
    middle toward `face`."""
    root, tip = Vector(root), Vector(tip)
    axis = tip - root
    length = axis.length
    frame = kit.frame_from(root + axis * 0.5, axis, face)  # local z along the leaf, local y its face

    def bow(local, direction):
        t = local.z / (length / 2)
        return Vector((local.x, local.y + belly * (1.0 - t * t), local.z))

    kit.blob(part, mat, None, width / 2, thickness / 2, length / 2, res=res, frame=frame, ex=0.85, ez=0.85,
             taper={"z": ("x", -point)}, deform=bow if belly else None)


def sprout(fig, stem, root, top, leaves, radius=0.03, bend=(0.0, 0.0, 0.0), pivot="HeadPivot"):
    """The sprout on a robot's crown: a short stem from `root` (inside the
    head) to `top`, and leaves from the top of the stem.

    `leaves` are (material, tip offset from the top, width, face) each; a
    leaf's root is a little inside the stem's end, so they read as one
    plant. Nodes: `Sprout` and `SproutLeaf_<n>`.
    """
    kit = fig.kit
    root, top = Vector(root), Vector(top)
    curve, _ = kit.catmull_rom([root, (root + top) / 2 + Vector(bend), top], samples=2)
    kit.tube(fig.part("Sprout", pivot), stem, curve, [radius] * len(curve), segments=6, cap_start=False)
    for index, (mat, offset, width, facing) in enumerate(leaves):
        offset = Vector(offset)
        leaf(kit, fig.part(f"SproutLeaf_{index + 1}", pivot), mat, top - offset.normalized() * radius * 0.6,
             top + offset, facing, width, 0.062, res=3, point=0.5, belly=0.02)


def moss(fig, node, mat, surface, core, clumps, pivot="HeadPivot"):
    """Cushions of moss on a surface. A clump is (target, radius) or
    (target, radius, lumps): one low cushion where the ray from `core`
    through `target` meets the surface and smaller lumps crowding its edge
    (three lumps in all unless `lumps` says otherwise), each a dome lying
    on the surface with its open rim sunk into it. The uneven lumps make a
    clump read as moss and not as a smooth pad or a leaf."""
    kit = fig.kit
    part = fig.part(node, pivot)
    for index, (target, radius, *rest) in enumerate(clumps):
        lumps = rest[0] if rest else 3
        hit, normal = surface.project(core, target)
        u = normal.orthogonal().normalized()
        v = normal.cross(u)
        for k in range(lumps):
            angle = 2.4 * (index + 1) + 2.3 * k
            size = radius * (0.74, 0.52, 0.44)[k % 3]
            spread = radius * (0.0 if k == 0 else 0.66)
            away = u * math.cos(angle) + v * math.sin(angle)
            at, up = surface.nearest(hit + away * spread)
            profile = [(size * 0.95, -size * 0.22), (size, size * 0.1), (size * 0.64, size * 0.5), (0.0, size * 0.64)]
            kit.lathe(part, mat, kit.frame_from(at, up, away), profile, 7, scale_xy=(1.0, 0.86))


# ------------------------------------------------------------------ body
def neck(fig, mat, centre, radius, height, segments=10):
    """A short collar between the chest and the head: a closed puck of
    `height` standing on `centre`, its ends inside the torso and the head.
    One node, `Neck`, on the body."""
    kit = fig.kit
    profile = [(0.0, 0.0), (radius * 0.94, 0.0), (radius, height * 0.15), (radius, height * 0.85),
               (radius * 0.94, height), (0.0, height)]
    kit.lathe(fig.part("Neck", "BodyPivot"), mat, kit.translation(Vector(centre)), profile, segments)


def shoulder_pad(fig, side, sx, mat, size=(0.15, 0.16, 0.135), offset=(0.035, 0.0, 0.03), square=1.0, res=4):
    """A pad over the shoulder ball, hung from the arm pivot and centred
    close to it, so a swinging arm turns it in place. Returns its surface
    and centre, for a bolt on it."""
    kit = fig.kit
    centre = fig.pivot(f"ArmPivot_{side}").translation + Vector((sx * offset[0], offset[1], offset[2]))
    kit.blob(fig.part(f"ShoulderPad_{side}", f"ArmPivot_{side}"), mat, centre, size[0], size[1], size[2], res=res,
             ex=square, ey=square, ez=square)
    return kit.Surface(fig.part(f"ShoulderPad_{side}")), centre


def wind_up_key(fig, mat, surface, z=1.05, reach=0.235, lobe=0.09, thickness=0.056, stem=0.036, lean=0.6):
    """The wind-up key in a toy robot's back: a stem straight out of the
    back and a bow of two round lobes, leaning `lean` radians from level so
    it reads from behind and from above. One node, `Key`, on the body."""
    kit = fig.kit
    root, _ = surface.project(Vector((0.0, 0.0, z)), Vector((0.0, -1.0, z)))
    end = root + Vector((0.0, -reach, 0.0))
    part = fig.part("Key", "BodyPivot")
    kit.capsule(part, mat, root + Vector((0.0, 0.05, 0.0)), stem, end, stem, segments=8, arc=2)
    across = Vector((math.cos(lean), 0.0, math.sin(lean)))  # across the bow, square to the stem
    flat = across.cross(Vector((0.0, -1.0, 0.0)))  # the bow's thin direction
    for sign in (-1.0, 1.0):
        centre = end + Vector((0.0, -lobe * 0.5, 0.0)) + across * (sign * lobe * 0.82)
        kit.blob(part, mat, None, lobe, lobe * 0.95, thickness / 2, res=3, ez=0.8,
                 frame=kit.frame_from(centre, flat, (0.0, -1.0, 0.0)))


def foot(fig, side, mat, shape):
    """A block foot under the shin: one rounded block that stands flat on
    z = 0 and reaches forward of the leg. `shape`: half sizes `rx`, `ry`
    (back, front) and `rz`, the squareness `square` and the offset `y`."""
    kit = fig.kit
    pivot = fig.pivot(f"KneePivot_{side}").translation
    square = shape["square"]
    kit.blob(fig.part(f"Foot_{side}", f"KneePivot_{side}"), mat,
             Vector((pivot.x, shape["y"], shape["rz"])), shape["rx"], shape["ry"], shape["rz"], res=4, ex=square,
             ey=square, ez=(square * 0.8, square))


# Shells that flare from a narrow neck in the joint ball out to the hand and
# the foot, as a toy robot's do. `neck` is the shell's radius in the ball.
ARM = dict(shoulder=0.104, elbow=0.088, neck=0.064, wrist=0.108, forearm=0.16, hand=0.084, segments=10)
LEG = dict(hip=0.132, knee=0.112, neck=0.084, ankle=0.14, ankle_z=0.15, segments=12)


def limbs(fig, shell, joint, hand, feet, foot_shape, arm=None, leg=None):
    """A robot's arms and legs, mitten hands and block feet.

    The upper arm and the thigh are the joints: bare rods in the joint
    material, from the ball on the shoulder or hip pivot to a ball on the
    elbow or knee pivot. The forearm and the shin are shells that start on
    a smaller ball inside that joint ball and flare to the wrist or ankle,
    so each shell leaves its ball at a steep angle, on a clean round edge,
    and turns in it without opening a gap. The shoulder pad and the hips
    cover the top of the rods; the elbow and knee balls show.
    """
    kit = fig.kit
    a, g = arm or ARM, leg or LEG
    for side, _ in F.SIDES:
        top, joint_pivot = fig.pivot(f"ArmPivot_{side}"), fig.pivot(f"ElbowPivot_{side}")
        kit.limb_segment(fig.part(f"UpperArm_{side}", f"ArmPivot_{side}"), joint, top, joint_pivot, a["shoulder"],
                         a["elbow"], segments=a["segments"], arc=3)
        kit.pivot_leg(fig.part(f"Forearm_{side}", f"ElbowPivot_{side}"), shell, joint_pivot, a["wrist"],
                      a["forearm"], top_radius=a["neck"], segments=a["segments"], arc=2)
        wrist = joint_pivot.translation + Vector((0.0, 0.0, -a["forearm"]))
        radius = a["hand"]
        # the hand is smaller than the cuff and hangs below it, so the two meet on a clean edge
        kit.blob(fig.part(f"Hand_{side}", f"ElbowPivot_{side}"), hand, wrist + Vector((0.0, 0.01, -radius * 0.9)),
                 radius * 0.95, radius, radius * 1.05, res=3)

        top, joint_pivot = fig.pivot(f"LegPivot_{side}"), fig.pivot(f"KneePivot_{side}")
        kit.limb_segment(fig.part(f"Thigh_{side}", f"LegPivot_{side}"), joint, top, joint_pivot, g["hip"], g["knee"],
                         segments=g["segments"], arc=3)
        kit.pivot_leg(fig.part(f"Shin_{side}", f"KneePivot_{side}"), shell, joint_pivot, g["ankle"],
                      joint_pivot.translation.z - g["ankle_z"], top_radius=g["neck"], segments=g["segments"], arc=2)
        foot(fig, side, feet, foot_shape)


def joints():
    """The joints of a robot built with `limbs` and `figure.head`."""
    return F.standard_joints(boots=False) + [("Foot_L", "Shin_L"), ("Foot_R", "Shin_R")]

