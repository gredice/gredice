"""Small winter visitors. The game animates each rigid part about its own pivot.

Use the kit in Blender space with forward = -Y. GLTF maps this to +Z.
One vertex-coloured mesh per joint keeps the glint with the eye through
a blink and lets every moving part share the same two materials.
"""

from math import cos, sin, tau

import bpy
import party_style as style
from mathutils import Euler, Matrix, Vector

from . import kit

INK = "ink_violet"
SNOW = "rime_light"
CREAM = "cream"
GOLD = "holiday_gold"
RED = "holiday_red"
CARAMEL = "nut_caramel"
BARK = "trunk"
ORANGE = "carrot_orange"
SIDES = ((1, "L"), (-1, "R"))


class Visitor:
    def __init__(self, species):
        self.species = species
        self.joints = {}
        self.body = self.joint("Body", (0, 0, 0), None)

    def joint(self, name, pivot, parent="Body"):
        part = kit.Part(self.species + "_" + name)
        self.joints[name] = (Vector(pivot), parent, part)
        return part

    def eyes(self, x, y, z, width, height, owl=False):
        for s, suffix in SIDES:
            center = (s * x, y, z)
            eye = self.joint("Eye" + suffix, center, "Head")
            if owl:
                egg(
                    eye,
                    GOLD,
                    (s * x, y + 0.014, z),
                    (width * 0.72, 0.033, height * 0.71),
                )
            egg(eye, INK, center, (width * 0.50, 0.031, height * 0.50), res=4)
            radius = max(0.012, 0.207 * width)
            egg(
                eye,
                CREAM,
                (s * x - 0.115 * width, y - 0.028, z + height * 0.165),
                (radius, 0.010, radius * 1.1),
                res=3,
            )

    def finish(self):
        mats = []
        for suffix, roughness in (("Coat", 0.62), ("Eyes", 0.35)):
            mat = bpy.data.materials.new("Material.Winter." + suffix)
            shader = style.principled(mat)
            style.set_surface(mat, roughness)
            color = mat.node_tree.nodes.new("ShaderNodeVertexColor")
            color.layer_name = "Color"
            mat.node_tree.links.new(color.outputs["Color"], shader.inputs["Base Color"])
            mats.append(mat)
        objects = {}
        for name, (position, parent, part) in self.joints.items():
            vertices = [v - position for v in part.verts]
            mesh = bpy.data.meshes.new(part.name)
            mesh.from_pydata(vertices, [], [f for f, _ in part.faces])
            mesh.materials.append(mats[int(name.startswith("Eye"))])
            colors = mesh.color_attributes.new(
                name="Color", type="FLOAT_COLOR", domain="CORNER"
            )
            shades = [
                (*style.seasonal_role_albedo(role)[0], 1) for role in part.materials
            ]
            for face, (_, slot) in zip(mesh.polygons, part.faces, strict=True):
                face.use_smooth = True
                for index in face.loop_indices:
                    colors.data[index].color = shades[slot]
            mesh.update()
            obj = bpy.data.objects.new(part.name, mesh)
            bpy.context.collection.objects.link(obj)
            if parent:
                obj.parent = objects[parent]
                obj.location = position - self.joints[parent][0]
            else:
                obj.location = position
            objects[name] = obj
        bpy.context.view_layer.update()
        coords = [v for _, _, p in self.joints.values() for v in p.verts]
        assert abs(min(v.z for v in coords)) < 1e-5, self.species
        assert max(max(abs(v.x), abs(v.y)) for v in coords) <= 0.45, self.species
        print(
            self.species,
            len(objects),
            "joints,",
            sum(p.triangles() for _, _, p in self.joints.values()),
            "triangles,",
            round(max(v.z for v in coords), 4),
            "height",
        )


def egg(part, role, center, radii, rot=(0, 0, 0), res=4, **options):
    frame = Matrix.Translation(center) @ Euler(rot).to_matrix().to_4x4()
    kit.blob(part, role, center, *radii, frame=frame, res=res, **options)


def limb(part, role, start, end, r0, r1=None):
    kit.capsule(part, role, start, r0, end, r0 if r1 is None else r1, segments=8, arc=2)


def collar(part, role, center, radius, width):
    ring = []
    for j in range(20):
        a = tau * j / 20
        for k in range(8):
            b = tau * k / 8
            r = radius + width * cos(b)
            ring.append(
                Vector(center) + Vector((r * cos(a), r * sin(a), width * sin(b)))
            )
    faces = []
    for j in range(20):
        for k in range(8):
            left = 8 * j
            right = 8 * ((j + 1) % 20)
            nxt = (k + 1) % 8
            faces.append((left + k, right + k, right + nxt, left + nxt))
    part.add(ring, faces, role)


def woodland(rig):
    fox = rig.species == "WinterFox"
    stoat = rig.species == "WinterStoat"
    stag = rig.species == "WinterReindeer"
    low = fox or stoat
    coat = "autumn_orange" if fox else SNOW if stoat else BARK if stag else CARAMEL
    body = rig.body
    h = 0.175 if stoat else 0.211 if fox else 0.385
    z = 0.31 if stoat else 0.377 if fox else 0.665
    width = 0.119 if stoat else 0.158 if fox else 0.172
    egg(
        body,
        coat,
        (0, 0.043, h),
        (width, 0.237, 0.105 if stoat else 0.148 if fox else 0.186),
        ex=0.87,
        ey=0.9,
        ez=(0.65, 0.9),
        taper={"y": ("x", 0.08)},
        res=6,
    )
    if not low:
        limb(body, coat, (0, -0.086, h + 0.027), (0, -0.156, z - 0.068), 0.134, 0.115)
    elif fox:
        egg(body, CREAM, (0, -0.109, h + 0.005), (0.113, 0.097, 0.123))
    head = rig.joint("Head", (0, -0.123, z - 0.066), "Body")
    half = 0.163 if stoat else 0.209 if fox else 0.201
    egg(
        head,
        coat,
        (0, -0.174, z),
        (half, 0.158, 0.15 if stoat else 0.18),
        ex=0.87,
        ez=0.89,
        res=6,
    )
    if fox:
        for s, _ in SIDES:
            egg(
                head,
                CREAM,
                (s * 0.117, -0.275, z - 0.062),
                (0.101, 0.046, 0.054),
                (0, -s * 0.3, 0),
            )
    egg(
        head,
        CREAM,
        (0, -0.304, z - 0.055),
        (0.091 if stoat else 0.119, 0.089, 0.073),
        ez=0.85,
    )
    egg(head, INK, (0, -0.385, z - 0.029), (0.041, 0.032, 0.031), ez=0.82)
    rig.eyes(
        0.078 if stoat else 0.098,
        -0.311,
        z + 0.028,
        0.075 if stoat else 0.082,
        0.102 if stoat else 0.112,
    )
    for s, suffix in SIDES:
        for prefix, y in (("F", -0.104), ("B", 0.19)):
            x = s * (0.069 if stoat else 0.095)
            leg = rig.joint("Leg" + prefix + suffix, (x, y, h))
            limb(
                leg,
                coat,
                (x, y, h),
                (x, y, 0.052),
                0.049 if stoat else 0.067,
                0.037 if stoat else 0.047,
            )
            egg(
                leg,
                CREAM if stoat else "conker",
                (x, y - 0.012, 0.045),
                (0.047 if stoat else 0.056, 0.067, 0.045),
                ez=(0.65, 0.93),
            )
        base = (s * half * 0.57, -0.15, z + 0.088)
        ear = rig.joint("Ear" + suffix, base, "Head")
        if fox:
            limb(ear, coat, base, (s * 0.18, -0.116, z + 0.278), 0.088, 0.016)
            egg(
                ear,
                "blossom_pink",
                (s * 0.14, -0.199, z + 0.17),
                (0.039, 0.021, 0.074),
                (0, s * 0.32, 0),
            )
        elif stoat:
            egg(ear, coat, (s * 0.129, -0.15, z + 0.112), (0.058, 0.041, 0.065))
            egg(
                ear,
                "blossom_pink",
                (s * 0.136, -0.183, z + 0.121),
                (0.035, 0.017, 0.041),
            )
        else:
            egg(
                ear,
                coat,
                (s * 0.205, -0.149, z + 0.117),
                (0.073, 0.061, 0.14),
                (0, s * 0.932, 0),
            )
            egg(
                ear,
                CREAM,
                (s * 0.211, -0.19, z + 0.129),
                (0.047, 0.031, 0.102),
                (0, s * 0.932, 0),
            )
            if stag:
                fork = (s * 0.218, -0.122, z + 0.25)
                limb(
                    head,
                    "nut_caramel",
                    (s * 0.092, -0.14, z + 0.112),
                    fork,
                    0.039,
                    0.032,
                )
                for dx, dz in ((-0.034, 0.137), (0.104, 0.071)):
                    limb(
                        head,
                        "nut_caramel",
                        fork,
                        (s * (0.218 + dx), -0.12, z + 0.25 + dz),
                        0.031,
                        0.02,
                    )
            else:
                for j in range(3):
                    egg(
                        body,
                        CREAM,
                        (s * (0.137 - 0.008 * j), 0.025 + 0.065 * j, h + 0.098),
                        (0.03, 0.032, 0.027),
                        res=3,
                    )
    if stag:
        collar(body, RED, (0, -0.122, 0.511), 0.131, 0.031)
        egg(body, GOLD, (0, -0.285, 0.48), (0.056, 0.05, 0.058))
    tail = rig.joint("Tail", (0, 0.227, h))
    if low:
        radius = 0.042 if stoat else 0.094
        fork = (0.207, 0.323, h + 0.084)
        limb(tail, coat, (0, 0.225, h), fork, radius * 0.62, radius)
        limb(
            tail, INK if stoat else SNOW, fork, (0.363, 0.247, h + 0.232), radius, 0.029
        )
    else:
        egg(tail, CREAM, (0, 0.257, h + 0.04), (0.069, 0.07, 0.092), (0.34, 0, 0))


def bird(rig):
    name = rig.species
    robin, owl, pecker, penguin = (
        name == n
        for n in ("WinterRobin", "WinterOwl", "WinterWoodpecker", "WinterPenguin")
    )
    coat, h, w = {
        "WinterRobin": (CARAMEL, 0.27, 0.127),
        "WinterOwl": (BARK, 0.428, 0.227),
        "WinterWoodpecker": (INK, 0.385, 0.14),
        "WinterPenguin": (INK, 0.488, 0.182),
    }[name]
    body = rig.body
    egg(body, coat, (0, 0.037, h * 0.547), (w, w, h * 0.51), ez=(0.77, 0.94), res=6)
    bib = ORANGE if robin else CREAM
    egg(body, bib, (0, 0.037 - w * 0.55, h * 0.528), (w * 0.81, w * 0.58, h * 0.396))
    head = rig.joint("Head", (0, -0.04, h - 0.056))
    egg(
        head,
        coat,
        (0, -0.04, h),
        (w * 1.08, w * 0.949, w * 0.977),
        ex=0.92,
        ez=0.92,
        res=6,
    )
    for s, suffix in SIDES:
        foot = rig.joint("LegF" + suffix, (s * w * 0.49, -0.025, 0.066))
        egg(
            foot,
            ORANGE,
            (s * w * 0.49, -0.057, 0.039),
            (0.057, 0.094, 0.039),
            ez=(0.65, 0.96),
        )
        wing = rig.joint("Wing" + suffix, (s * w * 0.86, -0.009, h * 0.79))
        egg(
            wing,
            coat if not robin else BARK,
            (s * w, 0.029, h * 0.55),
            (0.051, w * 0.655, h * 0.392),
            (-0.48, s * (-0.35 if penguin else -0.08), 0),
        )
        if pecker:
            for j in range(3):
                egg(
                    wing,
                    SNOW,
                    (s * 0.184, 0.017 + j * 0.041, 0.248 - j * 0.04),
                    (0.027, 0.028, 0.027),
                    res=3,
                )
        if owl:
            limb(
                head,
                BARK,
                (s * 0.14, -0.024, h + 0.115),
                (s * 0.215, -0.017, h + 0.227),
                0.074,
                0.016,
            )
            for k in range(2):
                egg(
                    body,
                    CARAMEL,
                    (s * (0.047 + k * 0.045), -0.208 + k * 0.013, h - 0.21),
                    (0.029, 0.017, 0.041),
                    (0, s * 0.33, 0),
                    res=3,
                )
        egg(
            head,
            bib,
            (s * w * 0.397, -0.04 - w * 0.706, h),
            (0.524 * w, 0.281 * w, 0.599 * w),
        )
    if penguin:
        collar(body, RED, (0, -0.013, 0.366), 0.184, 0.042)
        egg(
            body,
            RED,
            (0.093, -0.159, 0.27),
            (0.044, 0.022, 0.107),
            (0, -0.239, 0),
            ez=0.64,
        )
    else:
        tail = rig.joint("Tail", (0, w, h * 0.43))
        egg(
            tail,
            coat,
            (0, w + 0.047, h * 0.41),
            (w * 0.61, 0.135, 0.049),
            (-0.298, 0, 0),
        )
    if pecker:
        egg(head, RED, (0, -0.006, h + 0.116), (0.103, 0.118, 0.056))
    rig.eyes(
        0.45 * w,
        -0.042 - w * (1.079 if owl else 0.96),
        h + 0.018,
        0.53 * w,
        0.68 * w,
        owl,
    )
    kit.beak(
        head,
        INK if pecker else ORANGE,
        (0, -0.04 - w * 0.81, h - 0.036),
        (0, -0.04 - w - (0.148 if pecker else 0.068), h - 0.058),
        w * 0.256,
        0.015,
    )


def build(species):
    rig = Visitor(species)
    if species in ("WinterFox", "WinterStoat", "WinterReindeer", "WinterRoeDeer"):
        woodland(rig)
    else:
        bird(rig)
    rig.finish()
