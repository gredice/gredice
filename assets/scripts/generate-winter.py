"""Rebuild the winter review models. Run in Blender, optionally with -- 26 27 ..."""

import sys
from math import cos, sin, tau
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

sys.dont_write_bytecode = True
SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS))
import party_style as style

# Order matches the review checklist in gredice/gredice#6199.
MODELS = [
    "WinterSled",
    "WinterSnowHare",
    "WinterSnowFort",
    "WinterSkis",
    "WinterSnowballs",
    "WinterHollyPot",
    "WinterSnowdrops",
    "WinterColdFrame",
    "WinterBerryShrub",
    "WinterWheelbarrow",
    "WinterIceLantern",
    "WinterSteppingStones",
    "WinterSkates",
    "WinterIceSwan",
    "WinterSnowBorder",
    "WinterFir",
    "WinterWheat",
    "WinterAdventWreath",
    "WinterGate",
    "WinterLogReindeer",
    "WinterFrituleStall",
    "WinterLicitarStand",
    "WinterCocoaTable",
    "WinterMandarins",
    "WinterPostbox",
    "WinterLakeIce",
    "WinterSledTrack",
    "WinterSnowSteps",
    "WinterIceBricks",
    "WinterCliff",
    "WinterMagicIce",
    "WinterHollowTree",
    "WinterFox",
    "WinterRobin",
    "WinterOwl",
    "WinterRoeDeer",
    "WinterStoat",
    "WinterWoodpecker",
    "WinterReindeer",
    "WinterPenguin",
    "WinterSnowBorderCurve",
    "WinterSledTrackCurve",
    "WinterSledTrack_Angle",
]
ALIASES = {
    "white": "rime_light",
    "black": "ink_violet",
    "brown": "trunk",
    "pine": "evergreen",
    "red": "holiday_red",
    "blue": "enamel_blue",
    "gold": "holiday_gold",
    "pink": "blossom_pink",
    "ice": "ice_blue",
    "wood": "timber_light",
    "darkwood": "trunk",
}


class Model:
    """One draw per prop. Keep the parts editable as named vertex groups."""

    def __init__(self, name):
        self.bm = bmesh.new()
        self.color = self.bm.loops.layers.float_color.new("Color")
        self.deform = self.bm.verts.layers.deform.verify()
        self.mesh = bpy.data.meshes.new(name + "_Model")
        self.obj = bpy.data.objects.new(self.mesh.name, self.mesh)
        bpy.context.collection.objects.link(self.obj)

    def part(self, name, role, faces, center=(0, 0, 0), rot=(0, 0, 0)):
        colour, _ = style.seasonal_role_albedo(ALIASES.get(role, role))
        group = self.obj.vertex_groups.new(name=name)
        verts = {v for f in faces for v in f.verts}
        matrix = Matrix.Translation(Vector(center)) @ Euler(rot).to_matrix().to_4x4()
        for v in verts:
            v.co = matrix @ v.co
            v[self.deform][group.index] = 1
        for face in faces:
            face.smooth = True
            for loop in face.loops:
                loop[self.color] = (*colour, 1)

    def box(self, name, role, center, size, bevel=0.025, rot=(0, 0, 0)):
        half = Vector(size) / 2
        faces = style.add_box(
            self.bm, -half, half, min(bevel, min(half) * 0.92), segments=2
        )
        self.part(name, role, faces, center, rot)

    def ball(self, name, role, center, radii, rot=(0, 0, 0)):
        if isinstance(radii, (int, float)):
            radii = (radii,) * 3
        faces = style.add_blob(
            self.bm, (0, 0, 0), radii, subdivisions=3 if max(radii) > 0.195 else 2
        )
        self.part(name, role, faces, center, rot)

    def rod(self, name, role, start, end, radius, tip=None):
        axis = Vector(end) - Vector(start)
        radius2 = radius if tip is None else max(tip, 0.003)
        matrix = (
            Matrix.Translation((Vector(start) + Vector(end)) / 2)
            @ axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
        )
        result = bmesh.ops.create_cone(
            self.bm,
            cap_ends=True,
            cap_tris=False,
            segments=16 if radius > 0.12 else 10,
            radius1=radius,
            radius2=radius2,
            depth=axis.length,
            matrix=matrix,
        )
        verts = result["verts"]
        faces = {f for v in verts for f in v.link_faces}
        edges = [e for f in faces if len(f.verts) > 4 for e in f.edges]
        if edges and min(radius, radius2) > 0.012:
            before = set(self.bm.faces) - faces
            bmesh.ops.bevel(
                self.bm,
                geom=edges,
                offset=min(0.022, axis.length * 0.33, radius * 0.35, radius2 * 0.35),
                segments=2,
                affect="EDGES",
            )
            faces = set(self.bm.faces) - before
        self.part(name, role, faces)

    def ring(self, name, role, center, radius, tube, rot=(0, 0, 0)):
        steps, sides = 20, 8
        rows = []
        for i in range(steps):
            a = tau * i / steps
            row = []
            for j in range(sides):
                b = tau * j / sides
                r = radius + tube * cos(b)
                row.append(self.bm.verts.new((cos(a) * r, sin(a) * r, tube * sin(b))))
            rows.append(row)
        faces = [
            self.bm.faces.new(
                (rows[i - 1][j - 1], rows[i][j - 1], rows[i][j], rows[i - 1][j])
            )
            for i in range(steps)
            for j in range(sides)
        ]
        self.part(name, role, faces, center, rot)

    def save(self, name, terrain):
        bm = self.bm
        # Ground the lowest point, allowing a small border around each prop.
        lowest = min(v.co.z for v in bm.verts)
        extent = max(max(abs(v.co.x), abs(v.co.y)) for v in bm.verts)
        scale = 1 if terrain else min(1, 0.445 / extent)
        for v in bm.verts:
            v.co.z -= lowest
            v.co *= scale
        mat = bpy.data.materials.new("Material.Winter.Collection")
        shader = style.principled(mat)
        style.set_surface(mat, style.ROUGHNESS["satin"])
        color = mat.node_tree.nodes.new("ShaderNodeVertexColor")
        color.layer_name = "Color"
        mat.node_tree.links.new(color.outputs["Color"], shader.inputs["Base Color"])
        self.mesh.materials.append(mat)
        # Detach the moving gate and the surfaces lit by the night renderer.
        parts = {
            "WinterGate": {
                "Leaf": {"Picket", "Rail", "Garland", "Berry", "Bell", "Clapper"}
            },
            "WinterColdFrame": {"Glass": {"Glazing"}},
            "WinterIceLantern": {"Glow": {"Glow"}},
            "WinterAdventWreath": {"Glow": {"Flame"}},
            "WinterLakeIce": {"Glints": {"Bubble", "Glint"}},
            "WinterMagicIce": {"Glow": {"Aurora"}, "Glints": {"Bubble"}},
            "WinterCliff": {"Edges": {"Icicle", "Drift"}, "Cap": {"Cap"}},
        }
        for suffix, groups in parts.get(name, {}).items():
            indices = {
                g.index
                for g in self.obj.vertex_groups
                if g.name.split(".")[0] in groups
            }
            if not indices:
                raise ValueError(f"{name} has no groups for {suffix}")
            other = bm.copy()
            for geom, keep in ((other, True), (bm, False)):
                layer = geom.verts.layers.deform.active
                removed = [
                    v
                    for v in geom.verts
                    if bool(indices.intersection(v[layer].keys())) != keep
                ]
                bmesh.ops.delete(geom, geom=removed, context="VERTS")
            part = self.obj.copy()
            part.name = name + "_" + suffix
            part.data = self.mesh.copy()
            part.data.name = part.name
            bpy.context.collection.objects.link(part)
            style.replace_mesh(part, other)
        style.replace_mesh(self.obj, bm)
        bpy.context.view_layer.update()
        print(
            name,
            tuple(round(x, 3) for x in self.obj.dimensions),
            style.evaluated_triangles(self.obj),
        )
        bpy.ops.wm.save_as_mainfile(
            filepath=str(SCRIPTS.parent / "game-assets" / (name + ".blend")),
            compress=True,
        )


def build(i):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    name = MODELS[i - 1]
    if 33 <= i <= 40:
        from party_animals import winter

        winter.build(name)
        bpy.ops.wm.save_as_mainfile(
            filepath=str(SCRIPTS.parent / "game-assets" / (name + ".blend")),
            compress=True,
        )
        return
    model = Model(name)
    if i <= 15 or name == "WinterSnowBorderCurve":
        import winter_decorations

        winter_decorations.build(min(i, 15), model, curved=i > 40)
    elif 26 <= i <= 32 or name.startswith("WinterSledTrack"):
        import winter_blocks

        winter_blocks.build(27 if name == "WinterSledTrack_Angle" else i, model)
        if name == "WinterSledTrack_Angle":
            for v in model.bm.verts:
                x, y, z = v.co
                v.co = (-y, x, z * (0.5 - y))
    else:
        import winter_market

        winter_market.build(i, model)
    # Keep tile seams and the full two-cell wheelbarrow at authored scale.
    model.save(name, 26 <= i <= 31 or i in (10, 15, 41, 42, 43))


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    for index in map(int, args) if args else range(1, len(MODELS) + 1):
        build(index)
