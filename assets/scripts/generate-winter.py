"""Rebuild the winter review models. Run in Blender, optionally with -- 26 27 ..."""

import sys
from math import acos, ceil, cos, pi, sin, tau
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
ROUGHNESS = style.ROUGHNESS
MIN_BAND_AREA = 0.06


def band_for(roughness):
    if roughness <= 0.2:
        return "wet"
    if roughness <= 0.45:
        return "gloss"
    if roughness <= 0.675:
        return "satin"
    return "matte"


def vertex_colour_material(name, roughness):
    mat = bpy.data.materials.new(name)
    shader = style.principled(mat)
    style.set_surface(mat, roughness)
    color = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Color"
    mat.node_tree.links.new(color.outputs["Color"], shader.inputs["Base Color"])
    return mat


class Model:
    """Keep parts editable as named vertex groups and batch them by finish."""

    def __init__(self, name):
        self.bm = bmesh.new()
        self.color = self.bm.loops.layers.float_color.new("Color")
        self.deform = self.bm.verts.layers.deform.verify()
        self.mesh = bpy.data.meshes.new(name + "_Model")
        self.obj = bpy.data.objects.new(self.mesh.name, self.mesh)
        bpy.context.collection.objects.link(self.obj)
        self.bands = {}

    def part(self, name, role, faces, center=(0, 0, 0), rot=(0, 0, 0)):
        if role not in style.SCREEN_ROLES and role not in style.SEASONAL_ROLES:
            raise ValueError(f"{self.obj.name}/{name}: unknown colour role {role!r}")
        colour, roughness = style.seasonal_role_albedo(role)
        group = self.obj.vertex_groups.new(name=name)
        self.bands[group.index] = band_for(roughness)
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

    def ball(self, name, role, center, radii, rot=(0, 0, 0), *, detail=True):
        if isinstance(radii, (int, float)):
            radii = (radii,) * 3
        radius = max(radii)
        if not detail or radius <= 0.027 or radius > 0.195:
            faces = style.add_blob(
                self.bm, (0, 0, 0), radii, subdivisions=3 if radius > 0.195 else 2
            )
        else:
            order = sorted(range(3), key=lambda axis: radii[axis])
            if radii[order[1]] < 0.55 * radius:
                # Put the poles along a flame or petal, where extra meridians
                # cost triangles without changing its narrow silhouette.
                sides, latitudes = 8, 8
                axes = order
            elif radii[order[0]] < 0.33 * radius:
                # For a flat glint, spend the segments around the broad rim.
                sides, latitudes = (16 if radius <= 0.13 else 20), 4
                axes = order[1:] + order[:1]
            elif radius <= 0.085:
                sides, latitudes = 12, 6
                axes = (0, 1, 2)
            elif radius <= 0.13:
                sides, latitudes = 16, 6
                axes = (0, 1, 2)
            else:
                sides, latitudes = 20, 8
                axes = (0, 1, 2)
            verts = bmesh.ops.create_uvsphere(
                self.bm, u_segments=sides, v_segments=latitudes, radius=1
            )["verts"]
            inverse_axes = [axes.index(axis) for axis in range(3)]
            for v in verts:
                v.co = Vector(
                    tuple(v.co[axis] * r for axis, r in zip(inverse_axes, radii))
                )
            faces = {f for v in verts for f in v.link_faces}
            bmesh.ops.recalc_face_normals(self.bm, faces=list(faces))
        self.part(name, role, faces, center, rot)

    def rod(self, name, role, start, end, radius, tip=None):
        axis = Vector(end) - Vector(start)
        radius2 = radius if tip is None else max(tip, 0.003)
        silhouette = max(radius, radius2)
        # Pick the widest rim's segmentation from its silhouette at zoom 200.
        sides = 4 * max(3, ceil(pi / (4 * acos(1 - min(1, 0.003 / silhouette)))))
        matrix = (
            Matrix.Translation((Vector(start) + Vector(end)) / 2)
            @ axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
        )
        result = bmesh.ops.create_cone(
            self.bm,
            cap_ends=True,
            cap_tris=False,
            segments=sides,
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
                profile=0.5,
                clamp_overlap=True,
                affect="EDGES",
            )
            faces = set(self.bm.faces) - before
        self.part(name, role, faces)

    def ring(self, name, role, center, radius, tube, rot=(0, 0, 0)):
        steps = 12 if radius <= 0.06 else 16 if radius <= 0.11 else 20
        sides = 6 if tube <= 0.023 else 8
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

    def detach(self, suffix, indices, material):
        source = self.bm
        other = source.copy()
        for geometry, keep in ((other, True), (source, False)):
            layer = geometry.verts.layers.deform.active
            removed = [
                v
                for v in geometry.verts
                if bool(indices.intersection(v[layer].keys())) != keep
            ]
            bmesh.ops.delete(geometry, geom=removed, context="VERTS")
        part = self.obj.copy()
        part.name = self.obj.name.removesuffix("_Model") + "_" + suffix
        part.data = self.mesh.copy()
        part.data.name = part.name
        part.data.materials.append(material)
        bpy.context.collection.objects.link(part)
        style.replace_mesh(part, other)

    def save_bands(self):
        areas = dict.fromkeys(ROUGHNESS, 0.0)
        present = set()
        for face in self.bm.faces:
            group = next(iter(face.verts[0][self.deform].keys()))
            band = self.bands[group]
            present.add(group)
            areas[band] += face.calc_area()
        area = sum(areas.values())
        # A tiny rivet or highlight is rarely worth a separate mesh and
        # weather overlay. Preserve its colour and share the closest finish.
        groups = {band: set() for band in areas if areas[band] >= MIN_BAND_AREA * area}
        for group in present:
            band = self.bands[group]
            target = min(groups, key=lambda k: abs(ROUGHNESS[k] - ROUGHNESS[band]))
            groups[target].add(group)
        main_band = "satin" if "satin" in groups else max(groups, key=areas.get)
        for band, indices in groups.items():
            if band != main_band:
                self.detach(band.title(), indices, self.band_material(band))
        if main_band != "satin":
            self.obj.name = (
                self.obj.name.removesuffix("_Model") + "_" + main_band.title()
            )
            self.mesh.name = self.obj.name
        self.mesh.materials.append(self.band_material(main_band))
        style.replace_mesh(self.obj, self.bm)

    @staticmethod
    def band_material(band):
        return vertex_colour_material(
            "Material.Winter.Collection." + band.title(), ROUGHNESS[band]
        )

    def save(self, name, terrain):
        bm = self.bm
        # Ground the lowest point, allowing a small border around each prop.
        lowest = min(v.co.z for v in bm.verts)
        extent = max(max(abs(v.co.x), abs(v.co.y)) for v in bm.verts)
        scale = 1 if terrain else min(1, 0.445 / extent)
        for v in bm.verts:
            v.co.z -= lowest
            v.co *= scale
        # Detach the moving gate and the surfaces lit by the night renderer.
        parts = {
            "WinterGate": {
                "Leaf": {
                    "Picket",
                    "Rail",
                    "Wreath",
                    "Sprig",
                    "Berry",
                    "Bow",
                    "Bell",
                    "Clapper",
                }
            },
            "WinterColdFrame": {"Glass": {"Glazing"}},
            "WinterIceLantern": {"Glow": {"Glow"}},
            "WinterAdventWreath": {"Glow": {"Flame"}},
            "WinterLakeIce": {"Glints": {"Bubble", "Glint"}},
            "WinterMagicIce": {"Glow": {"Aurora"}, "Glints": {"Bubble"}},
            "WinterCliff": {
                "Edges": {"Icicle", "Drift"},
                "Cap": {"Cap"},
                "Lip": {"Lip"},
            },
            # Where a snowbank run stops, the game draws one of these instead.
            "WinterSnowBorder": {"EndA": {"EndA"}, "EndB": {"EndB"}, "Ends": {"Ends"}},
            "WinterSnowBorderCurve": {
                "EndA": {"EndA"},
                "EndB": {"EndB"},
                "Ends": {"Ends"},
            },
        }
        special = parts.get(name, {})
        if special:
            mat = vertex_colour_material(
                "Material.Winter.Collection", ROUGHNESS["satin"]
            )
            for suffix, groups in special.items():
                indices = {
                    g.index
                    for g in self.obj.vertex_groups
                    if g.name.split(".")[0] in groups
                }
                if not indices:
                    raise ValueError(f"{name} has no groups for {suffix}")
                self.detach(suffix, indices, mat)
        self.save_bands()
        bpy.context.view_layer.update()
        print(
            name,
            tuple(round(x, 3) for x in self.obj.dimensions),
            {
                obj.name: style.evaluated_triangles(obj)
                for obj in bpy.context.collection.objects
            },
        )
        save_source(name)


def save_source(name):
    bpy.ops.wm.save_as_mainfile(
        filepath=str(SCRIPTS.parent / "game-assets" / (name + ".blend")),
        compress=True,
    )


def build(i):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    name = MODELS[i - 1]
    if 33 <= i <= 40:
        # The animals are built by the animal runner from their own design
        # modules (party_animals/<name>.py), with its checks.
        import argparse
        import runpy

        runner = runpy.run_path(str(SCRIPTS / "party-animals.py"), run_name="party_animals_runner")
        runner["run"](name, argparse.Namespace(out_dir=None, glb_dir=None, no_checks=False))
        return
    if name == "WinterSnowdrops":
        import winter_decorations

        mesh = bpy.data.meshes.new(name + "_Model")
        obj = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.collection.objects.link(obj)
        material = Model.band_material("satin")
        mesh.materials.append(material)
        winter_decorations.build_snowdrops(obj, material)
        save_source(name)
        return
    if name == "WinterBerryShrub":
        import redesign_round2

        parts = []
        for suffix, band in (("Model", "satin"), ("Gloss", "gloss")):
            mesh = bpy.data.meshes.new(f"{name}_{suffix}")
            obj = bpy.data.objects.new(mesh.name, mesh)
            bpy.context.collection.objects.link(obj)
            mesh.materials.append(Model.band_material(band))
            parts.append(obj)
        redesign_round2.build_winter_berry_shrub(*parts)
        save_source(name)
        return
    model = Model(name)
    if name.startswith("WinterSnowBorder"):
        import touchup_winter

        touchup_winter.snow_bank(model, curve=i == 41)
    elif i < 15:
        import winter_decorations

        winter_decorations.build(i, model)
    elif name.startswith("WinterSledTrack"):
        import touchup_winter

        touchup_winter.sled_track(model, curve=i == 42, ramp=i == 43)
    elif 26 <= i <= 32:
        import winter_blocks

        winter_blocks.build(i, model)
    else:
        import winter_market

        winter_market.build(i, model)
    # Keep tile seams and the full two-cell wheelbarrow at authored scale.
    model.save(name, 26 <= i <= 31 or i in (10, 15, 41, 42, 43))


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    for index in map(int, args) if args else range(1, len(MODELS) + 1):
        build(index)
