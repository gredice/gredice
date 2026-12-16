"""Small garden prop builders shared by the party passes."""

import math

import bmesh
import bpy
from mathutils import Matrix

import party_style
from autumn_props import Model


def remove_lamp_foot(name):
    # Older split sources still include the stone under the post.
    foot = bpy.data.objects.get(name)
    if foot is not None:
        bpy.data.objects.remove(foot, do_unlink=True)


def jar_grass():
    """Small tufts rooted on the inside of the glass floor."""
    name = "FireflyJar_Grass"
    obj = bpy.data.objects.get(name)
    if obj is None:
        obj = bpy.data.objects.new(name, bpy.data.meshes.new(name + "_Mesh"))
        bpy.context.collection.objects.link(obj)
        material = bpy.data.materials.new("Material.FireflyJar.Grass")
        shader = party_style.principled(material)
        colour = material.node_tree.nodes.new("ShaderNodeVertexColor")
        colour.layer_name = "Color"
        material.node_tree.links.new(colour.outputs["Color"], shader.inputs["Base Color"])
        # Model.blade winds the two faces separately for upward-facing normals.
        material.use_backface_culling = True
        party_style.set_surface(material, party_style.ROUGHNESS["satin"])
        obj.data.materials.append(material)

    grass = Model()
    for x, y, turn, height in (
        (-0.058, 0.02, 0.2, 0.088),
        (0.052, 0.048, 1.1, 0.066),
        (0.012, -0.06, 2.4, 0.093),
        (-0.012, -0.006, 1.7, 0.061),
    ):
        for index in range(8):
            angle = turn + index * 2.4
            spread = (index + 1) / 8
            radius = 0.017 * spread
            root = (x + radius * math.cos(angle), y + radius * math.sin(angle), 0.024)
            grass.blade(
                root, angle, height * (1 - 0.52 * spread), 0.045 * spread, 0.03,
                "canopy", "crop_leaf_light" if index % 3 == 0 else "crop_leaf",
                steps=3, twist=0.4,
            )
    grass.commit(obj)


def jar_fireflies(rebuild, add_ellipsoid):
    """Keep the three moving meshes and one light shared across the fireflies."""
    def part(bm, kind):
        for x, y, z, turn in (
            (-0.067, 0.019, 0.193, 0.5),
            (0.026, 0.057, 0.141, -0.4),
            (0.039, -0.038, 0.163, -0.35),
        ):
            frame = Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, "Z")
            if kind == "Body":
                faces = add_ellipsoid(bm, (0, -0.014, 0.022), (0.018, 0.018, 0.023), 8, 5)
            elif kind == "Glow_Abdomen":
                faces = add_ellipsoid(bm, (0, 0.009, 0), (0.024, 0.026, 0.025), 10, 6)
            else:
                faces = []
                for side in (-1, 1):
                    wing = add_ellipsoid(bm, (0, 0, 0), (0.026, 0.014, 0.006), 8, 4)
                    pose = Matrix.Translation((side * 0.026, -0.01, 0.042))
                    pose @= Matrix.Rotation(-side * 0.4, 4, "Y")
                    for v in {v for f in wing for v in f.verts}:
                        v.co = pose @ v.co
                    faces.extend(wing)
            for v in {v for f in faces for v in f.verts}:
                v.co = frame @ v.co

    for kind in ("Body", "Glow_Abdomen", "Wings"):
        rebuild("FireflyJar_Firefly_" + kind, lambda bm: part(bm, kind), keep_uv=False)


def wet_paint(bm):
    """Wrap the sleeve with paint, leaving a wavy edge at either end."""
    rings = []
    for i in range(32):
        angle = math.tau * i / 32
        left = -0.55 + 0.083 * math.sin(3 * angle) + 0.054 * math.cos(5 * angle)
        right = 0.56 + 0.062 * math.cos(3 * angle) - 0.05 * math.sin(4 * angle)
        rings.append([
            bm.verts.new((x, radius * math.cos(angle), radius * math.sin(angle)))
            for x, radius in (
                (left - 0.018, 0.23), (left, 0.256), (left + 0.024, 0.26),
                (right - 0.024, 0.26), (right, 0.256), (right + 0.018, 0.23),
            )
        ])
    for index, row in enumerate(rings):
        prev = rings[index - 1]
        for j in range(len(row)):
            bm.faces.new((prev[j - 1], row[j - 1], row[j], prev[j]))


def paint_roller(paint, add_cylinder, assign, write_mesh):
    """Rest the painted roller and both handle collars on the same plane."""
    for name, role in (
        ("Sleeve", "enamel_blue"), ("SleeveShadow", "cream"),
        ("Yellow", "holiday_gold"), ("Handle", "holiday_gold"),
        ("Orange", "enamel_orange"), ("Frame", "steel"),
    ):
        paint("Material.PaintRoller." + name, role)

    roller = (-0.15, -0.78, 0.26)
    axis_x = (1, 0, 0)
    grip = (0, -1, 0)
    # The former hidden sleeve core is now the unpainted nap at each end.
    parts = {
        "Sleeve_Shadow": (roller, axis_x, 0.24, 1.52, 24, 0.065, None),
        "EndCap_Left": ((-0.94, -0.78, 0.26), axis_x, 0.2, 0.08, 20, 0.03, None),
        "EndCap_Right": ((0.64, -0.78, 0.26), axis_x, 0.21, 0.08, 20, 0.03, None),
        "EndHub": ((0.715, -0.78, 0.26), axis_x, 0.12, 0.1, 16, 0.03, None),
        "Handle": ((0.3, 0.62, 0.17), grip, 0.15, 0.6, 20, 0.04, 0.14),
        "Handle_Collar_Top": ((0.3, 0.28, 0.17), grip, 0.17, 0.11, 20, 0.035, None),
        "Handle_Collar_Bottom": ((0.3, 0.96, 0.17), grip, 0.17, 0.1, 20, 0.035, None),
    }
    for name, (centre, axis, radius, length, segments, bevel, top) in parts.items():
        obj = bpy.data.objects["PaintRoller_" + name]
        obj.matrix_world = Matrix.Translation(centre)
        bm = bmesh.new()
        assign(add_cylinder(
            bm, (0, 0, 0), axis, radius, length, segments, bevel, 2, radius_top=top
        ))
        write_mesh(obj, bm, world=False)

    sleeve = bpy.data.objects["PaintRoller_Sleeve"]
    sleeve.matrix_world = Matrix.Translation(roller)
    bm = bmesh.new()
    wet_paint(bm)
    assign(bm.faces)
    write_mesh(sleeve, bm, world=False, weighted=False)

    frame = bpy.data.objects["PaintRoller_Frame"]
    frame.matrix_world = Matrix.Identity(4)
    frame.data.bevel_depth = 0.055
    frame.data.bevel_resolution = 2
    frame.data.resolution_u = 6
    frame.data.use_fill_caps = True
    curve = frame.data.splines[0]
    curve.resolution_u = 6
    curve.use_smooth = True
    path = (
        (0.735, -0.78, 0.26), (0.96, -0.78, 0.26), (0.98, -0.40, 0.23),
        (0.52, -0.06, 0.20), (0.30, 0.26, 0.17),
    )
    for point, position in zip(curve.bezier_points, path, strict=True):
        point.co = position
