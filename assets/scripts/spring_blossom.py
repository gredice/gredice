"""One cupped flower per deciduous model, in garden units, facing up.

The renderer plants copies directly on the current crown (including procedural
leaves). Keep the template at the model origin, inside its existing bounds.
"""

import math

import bpy
from mathutils import Vector

import autumn_props
import party_style


def build_blossom(asset, petals, radius):
    name = f"{asset}_Blossom"
    obj = bpy.data.objects.get(name)
    if obj is None:
        obj = bpy.data.objects.new(name, bpy.data.meshes.new(name))
        bpy.context.collection.objects.link(obj)
        material = bpy.data.materials.new(f"Material.{asset}.Blossom")
        shader = party_style.principled(material)
        tree = material.node_tree
        colour = tree.nodes.new("ShaderNodeVertexColor")
        colour.layer_name = "Color"
        tree.links.new(colour.outputs["Color"], shader.inputs["Base Color"])
        obj.data.materials.append(material)
    autumn_props.surface(obj.data.materials[0], party_style.SEASONAL_ROLES["blossom_pink"][1])

    flower = autumn_props.Model()
    heart = flower.bm.verts.new((0, 0, 0.016))
    flower.normals[heart] = autumn_props.UP
    pink = autumn_props.albedo("blossom_pink")
    white = autumn_props.albedo("blossom_white")
    rim = []
    for petal in range(petals):
        # A low notch and three points along each rounded, upturned lip.
        for turn, reach, height in ((0, 0.47, 0.0), (0.17, 0.91, 0.022),
                                    (0.5, 1, 0.032), (0.83, 0.91, 0.022)):
            angle = math.tau * (petal + turn) / petals
            out = Vector((math.cos(angle), math.sin(angle), 0))
            vertex = flower.bm.verts.new(out * (reach * radius) + autumn_props.UP * height)
            flower.normals[vertex] = (autumn_props.UP - out * (0.8 - reach)).normalized()
            rim.append(vertex)
    for i, vertex in enumerate(rim):
        face = flower.bm.faces.new((heart, vertex, rim[(i + 1) % len(rim)]))
        flower.paint_verts([face], lambda p: white if p.xy.length < 0.001 else pink)
    flower.commit(obj)
