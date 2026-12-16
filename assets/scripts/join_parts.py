"""Joins the small parts of a prop into one mesh per material and class.

The game draws every mesh of a model on its own and derives the cheaper LOD
tiers per mesh, leaving a mesh under 60 triangles as it is. A prop built from
a hundred small parts therefore costs a hundred draws and keeps most of its
triangles at a distance. Joined, its parts simplify together.

The source parts stay in the file, in the `<asset>_Parts` collection, which is
in no scene: the exporter and the type bundle see only the joined meshes.
`restore` puts the parts back so a pass can rebuild them, `join` is the last
step of that pass:

    join_parts.restore("IceCreamCart")
    ...rebuild the parts...
    join_parts.join("IceCreamCart", lambda obj: f"IceCreamCart_{obj.active_material.name}")

A joined mesh holds what the exporter wrote for each part before: the same
triangles in the same order, in the model's space, with the parts' normals
kept as custom normals. It has no modifiers.
"""

import bpy
import numpy as np

JOINED = "joined_parts"


def stash_name(asset):
    return f"{asset}_Parts"


def restore(asset):
    """Puts the source parts back in the scene and removes the joined meshes."""
    stash = bpy.data.collections.get(stash_name(asset))
    if stash is None:
        return
    joined = [obj for obj in bpy.data.objects if JOINED in obj]
    home = joined[0].users_collection[0]
    for obj in joined:
        mesh = obj.data
        bpy.data.objects.remove(obj)
        bpy.data.meshes.remove(mesh)
    for obj in sorted(stash.objects, key=lambda part: part.name):
        home.objects.link(obj)
        stash.objects.unlink(obj)
    bpy.data.collections.remove(stash)
    bpy.context.view_layer.update()


def read_part(obj, depsgraph):
    """The part as the exporter sees it: triangles and corner data in model space."""
    evaluated = obj.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    mesh.calc_loop_triangles()
    vertex_count = len(mesh.vertices)
    corner_count = len(mesh.loops)
    triangle_count = len(mesh.loop_triangles)
    positions = np.empty(vertex_count * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", positions)
    corners = np.empty(triangle_count * 3, dtype=np.int32)
    mesh.loop_triangles.foreach_get("loops", corners)
    vertices = np.empty(triangle_count * 3, dtype=np.int32)
    mesh.loop_triangles.foreach_get("vertices", vertices)
    normals = np.empty(corner_count * 3, dtype=np.float32)
    mesh.corner_normals.foreach_get("vector", normals)
    uv = None
    if mesh.uv_layers.active is not None:
        uv = np.empty(corner_count * 2, dtype=np.float32)
        mesh.uv_layers.active.uv.foreach_get("vector", uv)
        uv = uv.reshape(-1, 2)[corners]
    if len(mesh.color_attributes):
        raise RuntimeError(f"{obj.name}: joining vertex colours is not supported")
    evaluated.to_mesh_clear()

    world = np.array(obj.matrix_world, dtype=np.float64)
    positions = positions.reshape(-1, 3).astype(np.float64) @ world[:3, :3].T + world[:3, 3]
    # Normals turn with the inverse transpose, which also covers a scaled part.
    normals = normals.reshape(-1, 3).astype(np.float64)[corners] @ np.linalg.inv(world[:3, :3])
    normals /= np.linalg.norm(normals, axis=1, keepdims=True)
    return positions, vertices, normals, uv


def build(name, members, home):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    materials = {obj.active_material for obj in members}
    if len(materials) != 1 or any(len(obj.material_slots) != 1 for obj in members):
        raise RuntimeError(f"{name}: parts must share one material")
    positions, vertices, normals, uvs = [], [], [], []
    offset = 0
    for obj in members:
        part_positions, part_vertices, part_normals, part_uv = read_part(obj, depsgraph)
        positions.append(part_positions)
        vertices.append(part_vertices + offset)
        normals.append(part_normals)
        uvs.append(part_uv)
        offset += len(part_positions)
    if any(uv is None for uv in uvs) and not all(uv is None for uv in uvs):
        raise RuntimeError(f"{name}: only some parts have UVs")
    positions = np.concatenate(positions)
    vertices = np.concatenate(vertices)
    normals = np.concatenate(normals)

    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(positions))
    mesh.loops.add(len(vertices))
    mesh.polygons.add(len(vertices) // 3)
    mesh.vertices.foreach_set("co", positions.astype(np.float32).ravel())
    mesh.loops.foreach_set("vertex_index", vertices)
    mesh.polygons.foreach_set("loop_start", np.arange(0, len(vertices), 3, dtype=np.int32))
    mesh.update(calc_edges=True)
    if uvs[0] is not None:
        layer = mesh.uv_layers.new(name="UVMap", do_init=False)
        layer.uv.foreach_set("vector", np.concatenate(uvs).astype(np.float32).ravel())
    mesh.normals_split_custom_set(normals.astype(np.float32).tolist())
    mesh.materials.append(members[0].active_material)
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    obj[JOINED] = len(members)
    home.objects.link(obj)
    return obj


def join(asset, output_name):
    """Joins the mesh parts of `asset` that `output_name(obj)` gives a name.

    Parts it returns None for stay in the scene as they are. Returns the joined
    objects by name.
    """
    if bpy.data.collections.get(stash_name(asset)) is not None:
        raise RuntimeError(f"{asset}: restore the parts before joining again")
    groups = {}
    for obj in sorted(bpy.context.scene.objects, key=lambda part: part.name):
        if obj.type != "MESH" or not obj.name.startswith(f"{asset}_"):
            continue
        name = output_name(obj)
        if name is not None:
            groups.setdefault(name, []).append(obj)
    home = next(iter(groups.values()))[0].users_collection[0]
    joined = {name: build(name, members, home) for name, members in sorted(groups.items())}

    stash = bpy.data.collections.new(stash_name(asset))
    stash.use_fake_user = True
    for members in groups.values():
        for obj in members:
            for collection in list(obj.users_collection):
                collection.objects.unlink(obj)
            stash.objects.link(obj)
    bpy.context.view_layer.update()
    for name, obj in joined.items():
        triangles = len(obj.data.polygons)
        print(f"    joined {name}: {len(groups[name])} parts, {triangles} tris")
    return joined
