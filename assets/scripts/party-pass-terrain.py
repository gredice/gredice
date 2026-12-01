"""Restyle terrain, paths and ground cover for the toy-diorama look in GAME_ART.md.

Covers the stone, polished stone, gravel and sand terrain blocks with their
ramps and stairs, the stone and wooden walkways, the small wooden bridge, the
three mulches, the hay bale and the unused ground environment cube.

Terrain keeps flush outer walls. Exposed sides are rounded at runtime by
`entities/terrainRim`. Stone uses a 2×2 grid of rounded half-tile slabs on
the floor, slopes and treads. A top bevel marks every shared block edge,
including on polished stone, which keeps a smooth surface inside the tile.

Timber keeps the shared wood profile: plank, stringer and peg materials of the
walkway and bridge are reference materials for every other wooden prop and are
only reshaped, never recoloured. Object names, origins and material slots stay
as they were, so the runtime finds the same nodes.

Run from the repository root, then export the touched assets:

    /Applications/Blender.app/Contents/MacOS/Blender -b \
        --python assets/scripts/party-pass-terrain.py
    (cd assets && Blender -b --python export-game-assets.py -- --asset BlockStone ...)

Pass `-- --asset BlockStone` to limit the run to one source file. The script
rebuilds every mesh from scratch, so it is safe to run again.
"""

import argparse
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mulch_layouts  # noqa: E402
import party_style  # noqa: E402

ASSETS_DIR = Path(__file__).resolve().parents[1] / "game-assets"
TEXTURES_DIR = Path(__file__).resolve().parents[1] / "game-textures"

TERRAIN_TOP = 0.4

# On-screen colour of a sunlit top face, and roughness. Converted to albedo
# with party_style.screen_to_albedo, so they match the role table. That fit
# ignores the blue the sky fill adds to a top face; in the game warm ground
# loses a little saturation, so sand and gravel are authored a step warmer
# than they should look (sand shows about #f1d29a, gravel about #d7c8ad).
SCREEN = {
    # Stone roles: cool tinted neutrals around the "stone" role #b3bdd3.
    "stone_light": ("#bfc8dd", 0.6),
    "stone": ("#b3bdd3", 0.6),
    "stone_dark": ("#a5b0c9", 0.6),
    # Polished stone: a warm cream sandstone neutral, lighter and a little
    # glossier than paving, so it never reads as snow (cool blue-white) or as
    # the cool stone paving. The sky fill cools a warm top face, so it is
    # authored a step warmer: it shows about #ebd6c6 in the game.
    "polished_stone": ("#edd6b1", 0.5),
    # Gravel: warm grey-beige neutral, light and dark pebbles around it.
    "gravel": ("#d5c696", 0.78),
    # Pebbles stay close to the bed so they read as texture, not as dots.
    "gravel_light": ("#e6d9b2", 0.6),
    "gravel_dark": ("#c2b083", 0.6),
    # Sand: warm and pale.
    "sand": ("#efd082", 0.8),
    # Stepping stones: stone role, with a warmer accent stone.
    "walk_stone_light": ("#c3cce0", 0.6),
    "walk_stone": ("#b3bdd3", 0.6),
    "walk_stone_warm": ("#d8c3a0", 0.6),
    # Walkway pegs: a dark wood accent, kept above the darkest soil value.
    "peg": ("#9c5424", 0.55),
    # Ground cover. Hay and straw take the seasonal hay role.
    "hay": party_style.SEASONAL_ROLES["hay"],
    # Mulch: the main piece colour of each layout in mulch_layouts.py, which
    # also holds the bed and the lighter and darker piece tones.
    "mulch_coconut": (mulch_layouts.TONES["mulch_coconut"]["main"], 0.8),
    "mulch_hay": (mulch_layouts.TONES["mulch_hay"]["main"], 0.8),
    "mulch_wood": (mulch_layouts.TONES["mulch_wood"]["main"], 0.8),
    "grass": ("#7bd03a", 0.7),
}

# Material name -> colour role, per source file. Materials not listed (the
# shared wood profile) keep their values.
MATERIAL_ROLES = {
    "BlockStone.blend": {
        "Material.BlockStone.Large": "stone_light",
        "Material.BlockStone.Mid": "stone",
        "Material.BlockStone.Dark": "stone_dark",
    },
    "BlockStoneAngle.blend": {
        "Material.BlockStone.Large": "stone_light",
        "Material.BlockStone.Mid": "stone",
        "Material.BlockStone.Dark": "stone_dark",
    },
    "BlockStoneStairs.blend": {
        "Material.BlockStone.Large": "stone_light",
        "Material.BlockStone.Mid": "stone",
        "Material.BlockStone.Dark": "stone_dark",
    },
    "BlockStoneStairsCorner.blend": {
        "Material.BlockStone.Large": "stone_light",
        "Material.BlockStone.Mid": "stone",
        "Material.BlockStone.Dark": "stone_dark",
    },
    "BlockPolishedStone.blend": {
        "Material.BlockPolishedStone.Surface": "polished_stone",
    },
    "BlockPolishedStoneAngle.blend": {
        "Material.BlockPolishedStone.Surface": "polished_stone",
    },
    "BlockPolishedStoneStairs.blend": {
        "Material.BlockPolishedStone.Surface": "polished_stone",
    },
    "BlockPolishedStoneStairsCorner.blend": {
        "Material.BlockPolishedStone.Surface": "polished_stone",
    },
    "BlockGravel.blend": {
        "Material.BlockGravel.Base": "gravel",
        "Material.BlockGravel.PiecesLight": "gravel_light",
        "Material.BlockGravel.PiecesDark": "gravel_dark",
    },
    "BlockGravelAngle.blend": {
        "Material.BlockGravel.Base": "gravel",
        "Material.BlockGravel.PiecesLight": "gravel_light",
        "Material.BlockGravel.PiecesDark": "gravel_dark",
    },
    "BlockSand.blend": {"Material.Sand": "sand"},
    "BlockSandAngle.blend": {"Material.Sand.001": "sand"},
    "StoneWalkway.blend": {
        "Material.StoneWalkway.LightStone": "walk_stone_light",
        "Material.StoneWalkway.MidStone": "walk_stone",
        "Material.StoneWalkway.WarmStone": "walk_stone_warm",
    },
    # Plank colours are the shared wood profile; only the pegs change.
    "WoodenWalkway.blend": {"Material.WoodenWalkway.Pegs": "peg"},
    # Every bridge material is a shared wood profile reference.
    "SmallWoodenBridge.blend": {},
    "MulchCoconut.blend": {"Material.ColorPaletteMain": "mulch_coconut"},
    "MulchHey.blend": {"Material.ColorPaletteMain": "mulch_hay"},
    "MulchWood.blend": {"Material.ColorPaletteMain": "mulch_wood"},
    "BaleHey.blend": {"Material.ColorPaletteMain": "hay"},
    "GroundEnvironment.blend": {"Material.Grass": "grass"},
}


# Shared painted textures by material, with the linear average colour each
# was painted to. Gravel takes the calm path texture, multiplied down to its
# grey-beige albedo; one repeat per tile, so unrotated neighbours join
# without a seam.
TEXTURED_MATERIALS = {
    "Material.BlockGravel.Base": ("path.webp", party_style.hex_to_linear("#e0a765")),
}


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--asset", action="append", default=[])
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    return parser.parse_args(argv)


# ---------------------------------------------------------------- materials
def apply_palette(file_name):
    for material_name, role in MATERIAL_ROLES[file_name].items():
        material = bpy.data.materials.get(material_name)
        if material is None:
            raise RuntimeError(f"{file_name}: missing material {material_name}")
        hex_value, roughness = SCREEN[role]
        albedo = party_style.screen_to_albedo(hex_value)
        # Flat colour, no texture: unlinks the old palette atlas lookups too.
        party_style.set_flat_colour(material, albedo, roughness)
        for node in [
            n for n in material.node_tree.nodes if n.type in {"TEX_IMAGE", "MIX"}
        ]:
            material.node_tree.nodes.remove(node)
        textured = TEXTURED_MATERIALS.get(material_name)
        if textured:
            apply_texture(material, albedo, *textured)
        print(f"  {party_style.describe_material(material)}")


def apply_texture(material, albedo, texture_name, texture_average):
    """Multiplies a shared painted texture down to the material's albedo.

    The texture is painted in the colour players see; a multiply node with a
    constant colour exports as the glTF base colour factor.
    """
    tree = material.node_tree
    shader = party_style.principled(material)
    image = bpy.data.images.load(
        str(TEXTURES_DIR / texture_name), check_existing=True
    )
    image.pack()
    texture = tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    texture.location = (shader.location.x - 520, shader.location.y)
    mix = tree.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.location = (shader.location.x - 220, shader.location.y)
    mix.inputs[0].default_value = 1.0
    factor = [channel / average for channel, average in zip(albedo, texture_average)]
    mix.inputs[7].default_value = (*factor, 1.0)
    tree.links.new(texture.outputs["Color"], mix.inputs[6])
    tree.links.new(mix.outputs[2], shader.inputs["Base Color"])


# ------------------------------------------------------------------ helpers
def planar_uvs(bm, scale=1.0):
    """Top-down UVs from position: continuous, so they add no seams."""
    layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            loop[layer].uv = (loop.vert.co.x * scale, loop.vert.co.y * scale)


def delete_bottom_faces(bm, floor=0.0):
    """Drops faces lying on the ground. They are never seen."""
    bottom = [
        face
        for face in bm.faces
        if face.normal.z < -0.99
        and all(abs(vert.co.z - floor) < 1e-5 for vert in face.verts)
    ]
    bmesh.ops.delete(bm, geom=bottom, context="FACES_ONLY")


# Edges folding more than this stay sharp. Two bevel segments on a right
# angle fold 45 degrees each, so bevels still shade smooth.
SHARP_ANGLE = math.radians(55)


def write_mesh(obj, bm, smooth=True, weighted=True):
    """Writes `bm` into `obj`, smooth shaded, replacing shaping modifiers.

    Edges left unbevelled on purpose (tile walls, the underside of a tread)
    are marked sharp, so smoothing never bends the light across a flat face.
    """
    for face in bm.faces:
        face.smooth = smooth
    for edge in bm.edges:
        if len(edge.link_faces) == 2:
            a, b = edge.link_faces
            if a.normal.angle(b.normal, 0.0) > SHARP_ANGLE:
                edge.smooth = False
    party_style.replace_mesh(obj, bm, weighted_normals=weighted)
    for modifier in obj.modifiers:
        if modifier.type == "WEIGHTED_NORMAL":
            modifier.keep_sharp = True
    # Geometry nodes are baked away: the 5.2 exporter renames their meshes.
    for modifier in list(obj.modifiers):
        if modifier.type == "NODES":
            obj.modifiers.remove(modifier)
    obj.data.update()


def snap_extent(bm, axis, low, high, tolerance=1e-4):
    """Snaps coordinates within `tolerance` of the tile limits onto them."""
    for vert in bm.verts:
        value = vert.co[axis]
        if abs(value - low) < tolerance:
            vert.co[axis] = low
        elif abs(value - high) < tolerance:
            vert.co[axis] = high


def sharp_tile_sides(low, high):
    """Sides of a box that lie on the tile boundary, plus its underside."""
    sides = ["-z"]
    for axis, name in ((0, "x"), (1, "y")):
        if low[axis] <= -0.5 + 1e-6:
            sides.append(f"-{name}")
        if high[axis] >= 0.5 - 1e-6:
            sides.append(f"+{name}")
    return sides


# ---------------------------------------------------------- stone paving
# Slabs meet at the tile centre lines and the tile boundaries. The bevel
# forms the same groove at either joint while the walls below it meet flush.
PAVER_STARTS = (-0.5, 0.0)
PAVER_SIZE = 0.5
STONE_RADIUS = 0.045
STONE_SEGMENTS = 2
PAVER_THICKNESS = 0.075
PAVER_BED_DEPTH = 0.05


def add_stone_piece(bm, low, high, sharp, ramp=False):
    boundaries = sharp_tile_sides(low, high)[1:]
    # The ramp's toe has zero thickness. Its side bevels run down to it.
    if ramp and "-x" in boundaries:
        boundaries.remove("-x")
    party_style.add_box(
        bm, low, high, STONE_RADIUS, STONE_SEGMENTS, sharp, round_top_sides=boundaries
    )


def slope_stone(bm):
    """Follow the ramp plane and taper the bevel into the zero-height toe."""
    toe_end = -0.5 + STONE_RADIUS / RAMP_SLOPE
    bmesh.ops.bisect_plane(
        bm,
        geom=[*bm.verts, *bm.edges, *bm.faces],
        dist=1e-6,
        plane_co=(toe_end, 0, 0),
        plane_no=(1, 0, 0),
    )
    for vert in bm.verts:
        height = (vert.co.x + 0.5) * RAMP_SLOPE
        drop = (TERRAIN_TOP - vert.co.z) * min(1.0, height / STONE_RADIUS)
        vert.co.z = height - drop
    bmesh.ops.remove_doubles(
        bm, verts=[vert for vert in bm.verts if vert.co.x == -0.5], dist=1e-6
    )
    bmesh.ops.bisect_plane(
        bm,
        geom=[*bm.verts, *bm.edges, *bm.faces],
        dist=1e-6,
        plane_co=(0, 0, 0),
        plane_no=(0, 0, 1),
        clear_inner=True,
    )


def build_paved_bed(bm, ramp=False):
    """The bed under the slabs: a flush box, or a wedge on a ramp."""
    bed_top = TERRAIN_TOP - PAVER_BED_DEPTH
    if not ramp:
        party_style.add_box(bm, (-0.5, -0.5, 0.0), (0.5, 0.5, bed_top))
        return
    # The ramp rises along +x from 0 at x = -0.5 to the full height at 0.5.
    x0 = -0.5 + PAVER_BED_DEPTH / TERRAIN_TOP
    profile = [(x0, 0.0), (0.5, 0.0), (0.5, bed_top)]
    verts = []
    for y in (-0.5, 0.5):
        verts.append([bm.verts.new((x, y, z)) for x, z in profile])
    front, back = verts
    bm.faces.new([front[0], front[1], front[2]])
    bm.faces.new([back[2], back[1], back[0]])
    for i in range(3):
        j = (i + 1) % 3
        bm.faces.new([front[j], front[i], back[i], back[j]])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.normal_update()


RAMP_SLOPE = TERRAIN_TOP


def ramp_height(x, y):
    return max(0.0, min(TERRAIN_TOP, (x + 0.5) * RAMP_SLOPE))


def build_stone_floor(prefix, ramp=False):
    for suffix in ("Large", "Mid"):
        obj = bpy.data.objects[f"{prefix}_{suffix}"]
        bm = bmesh.new()
        for x in PAVER_STARTS:
            for y in PAVER_STARTS:
                if (x == y) != (suffix == "Large"):
                    continue
                low = (x, y, TERRAIN_TOP - PAVER_THICKNESS)
                high = (x + PAVER_SIZE, y + PAVER_SIZE, TERRAIN_TOP)
                add_stone_piece(bm, low, high, sharp_tile_sides(low, high), ramp)
        if ramp:
            slope_stone(bm)
        bm.normal_update()
        delete_bottom_faces(bm)
        snap_extent(bm, 0, -0.5, 0.5)
        snap_extent(bm, 1, -0.5, 0.5)
        planar_uvs(bm)
        write_mesh(obj, bm)
    obj = bpy.data.objects[f"{prefix}_Dark"]
    bm = bmesh.new()
    build_paved_bed(bm, ramp=ramp)
    bm.normal_update()
    delete_bottom_faces(bm)
    planar_uvs(bm)
    # The bed is a flush block with flat faces: no smoothing across corners.
    write_mesh(obj, bm, smooth=False, weighted=False)


# ------------------------------------------------------------------ stairs
def build_stairs(pieces_by_object):
    """`pieces_by_object` maps an object name to (low, high, sharp sides)."""
    for object_name, pieces in pieces_by_object.items():
        obj = bpy.data.objects[object_name]
        bm = bmesh.new()
        for low, high, sharp in pieces:
            add_stone_piece(bm, low, high, sharp)
        bm.normal_update()
        delete_bottom_faces(bm)
        snap_extent(bm, 0, -0.5, 0.5)
        snap_extent(bm, 1, -0.5, 0.5)
        planar_uvs(bm)
        write_mesh(obj, bm)


# Straight stairs rise along +x: a lower tread at 0.2 for x < 0 and an upper
# tread at 0.4 for x > 0. The lower tread sits flush against the riser.
LOW = 0.2
HIGH = TERRAIN_TOP
STRAIGHT_LOWER = {
    # Quarter pieces either side of y = 0 meet in a rounded joint.
    "-y": ((-0.5, -0.5, 0.0), (0.0, 0.0, LOW), ["-z", "-y", "+x"]),
    "+y": ((-0.5, 0.0, 0.0), (0.0, 0.5, LOW), ["-z", "+y", "+x"]),
}
STRAIGHT_UPPER = {
    "-y": ((0.0, -0.5, 0.0), (0.5, 0.0, HIGH), ["-z", "-y", "+x"]),
    "+y": ((0.0, 0.0, 0.0), (0.5, 0.5, HIGH), ["-z", "+y", "+x"]),
}


def restyle_stone_stairs():
    build_stairs(
        {
            "Block_Stone_Stairs_Large": [
                STRAIGHT_UPPER["+y"],
                STRAIGHT_LOWER["-y"],
            ],
            "Block_Stone_Stairs_Mid": [STRAIGHT_UPPER["-y"]],
            "Block_Stone_Stairs_Dark": [STRAIGHT_LOWER["+y"]],
        }
    )


def restyle_polished_stairs():
    # One smooth piece per tread, no joint between quarters.
    build_stairs(
        {
            "Block_Polished_Stone_Stairs": [
                ((-0.5, -0.5, 0.0), (0.0, 0.5, LOW), ["-z", "-y", "+y", "+x"]),
                ((0.0, -0.5, 0.0), (0.5, 0.5, HIGH), ["-z", "-y", "+y", "+x"]),
            ]
        }
    )


# Corner stairs: the upper quarter sits at +x/+y (runtime +X/-Z) and an
# L-shaped lower tread wraps it on the -x and -y sides.
CORNER_UPPER = ((0.0, 0.0, 0.0), (0.5, 0.5, HIGH), ["-z", "+x", "+y"])
CORNER_LOWER_CORNER = ((-0.5, -0.5, 0.0), (0.0, 0.0, LOW), ["-z"])
CORNER_LOWER_X = ((0.0, -0.5, 0.0), (0.5, 0.0, LOW), ["-z", "+x", "+y"])
CORNER_LOWER_Y = ((-0.5, 0.0, 0.0), (0.0, 0.5, LOW), ["-z", "+y", "+x"])


def restyle_stone_stairs_corner():
    build_stairs(
        {
            "Block_Stone_Stairs_Corner_Large": [CORNER_UPPER, CORNER_LOWER_CORNER],
            "Block_Stone_Stairs_Corner_Mid": [CORNER_LOWER_X],
            "Block_Stone_Stairs_Corner_Dark": [CORNER_LOWER_Y],
        }
    )


def restyle_polished_stairs_corner():
    # The lower L is one tread: its quarters meet flat, without a joint.
    build_stairs(
        {
            "Block_Polished_Stone_Stairs_Corner": [
                CORNER_UPPER,
                ((-0.5, -0.5, 0.0), (0.0, 0.0, LOW), ["-z", "+x", "+y"]),
                ((0.0, -0.5, 0.0), (0.5, 0.0, LOW), ["-z", "+x", "+y", "-x"]),
                ((-0.5, 0.0, 0.0), (0.0, 0.5, LOW), ["-z", "+y", "+x", "-y"]),
            ]
        }
    )


# ---------------------------------------------------------- plain blocks
def flush_box(bm, low=(-0.5, -0.5, 0.0), high=(0.5, 0.5, TERRAIN_TOP)):
    party_style.add_box(bm, low, high)


def flush_wedge(bm, top=TERRAIN_TOP, z_offset=0.0):
    """A ramp rising along +x, with flat faces so neighbours join flush."""
    corners = {}
    for x in (-0.5, 0.5):
        for y in (-0.5, 0.5):
            corners[(x, y, 0)] = bm.verts.new((x, y, z_offset))
    for y in (-0.5, 0.5):
        corners[(0.5, y, 1)] = bm.verts.new((0.5, y, z_offset + top))
    c = corners
    bm.faces.new([c[(-0.5, -0.5, 0)], c[(-0.5, 0.5, 0)], c[(0.5, 0.5, 0)], c[(0.5, -0.5, 0)]])
    bm.faces.new([c[(-0.5, -0.5, 0)], c[(0.5, -0.5, 0)], c[(0.5, -0.5, 1)]])
    bm.faces.new([c[(0.5, -0.5, 0)], c[(0.5, 0.5, 0)], c[(0.5, 0.5, 1)], c[(0.5, -0.5, 1)]])
    bm.faces.new([c[(-0.5, 0.5, 0)], c[(0.5, 0.5, 1)], c[(0.5, 0.5, 0)]])
    bm.faces.new([c[(-0.5, -0.5, 0)], c[(0.5, -0.5, 1)], c[(0.5, 0.5, 1)], c[(-0.5, 0.5, 0)]])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.normal_update()


def restyle_polished_block():
    obj = bpy.data.objects["Block_Polished_Stone"]
    bm = bmesh.new()
    low = (-0.5, -0.5, 0.0)
    high = (0.5, 0.5, TERRAIN_TOP)
    add_stone_piece(bm, low, high, sharp_tile_sides(low, high))
    bm.normal_update()
    planar_uvs(bm)
    write_mesh(obj, bm)


def restyle_polished_angle():
    obj = bpy.data.objects["Block_Polished_Stone_Angle"]
    bm = bmesh.new()
    low = (-0.5, -0.5, 0.0)
    high = (0.5, 0.5, TERRAIN_TOP)
    add_stone_piece(bm, low, high, sharp_tile_sides(low, high), ramp=True)
    slope_stone(bm)
    bm.normal_update()
    planar_uvs(bm)
    write_mesh(obj, bm)


def restyle_sand(object_name, wedge):
    """Bakes the old geometry-node transform into a plain flush block."""
    obj = bpy.data.objects[object_name]
    # The origin sits at half height, 0.2 above the ground.
    bm = bmesh.new()
    if wedge:
        flush_wedge(bm, z_offset=-0.2)
    else:
        flush_box(bm, (-0.5, -0.5, -0.2), (0.5, 0.5, 0.2))
    planar_uvs(bm)
    write_mesh(obj, bm, smooth=False, weighted=False)


# ------------------------------------------------------------------ gravel
# A few large, flattened pebbles set into the gravel bed. Few large marks
# read calmer than many small ones. Sizes and places are irregular, with no
# row or column in common, so a floor of unrotated tiles does not read as a
# grid of dots. (x, y, radius x, radius y, angle)
GRAVEL_LIGHT = [
    (-0.26, 0.17, 0.12, 0.085, 0.5),
    (0.2, -0.27, 0.1, 0.072, 2.3),
]
GRAVEL_DARK = [
    (0.16, 0.2, 0.085, 0.065, 1.3),
    (-0.31, -0.24, 0.075, 0.058, 0.2),
    (0.33, -0.02, 0.065, 0.05, 1.9),
]
# The flat bed sits a little under the tile top so the pebbles show; the
# highest pebble reaches the top exactly.
GRAVEL_BED_TOP = 0.386
GRAVEL_RELIEF = TERRAIN_TOP - GRAVEL_BED_TOP


def add_pebble(bm, x, y, rx, ry, angle, base_z, relief, slope=0.0):
    """A flattened pebble lying on a surface that rises `slope` per unit x."""
    result = bmesh.ops.create_uvsphere(
        bm, u_segments=12, v_segments=5, radius=1.0
    )
    verts = result["verts"]
    cos_a, sin_a = math.cos(angle), math.sin(angle)
    # Lay the pebble in the surface: along the slope, across it, and out of it.
    along = Vector((1.0, 0.0, slope)).normalized()
    across = Vector((0.0, 1.0, 0.0))
    normal = Vector((-slope, 0.0, 1.0)).normalized()
    for vert in verts:
        local = vert.co.copy()
        px, py = local.x * rx, local.y * ry
        # Only the upper half shows; the rest sinks into the bed.
        pz = local.z * (relief if local.z > 0 else relief * 0.6)
        u = px * cos_a - py * sin_a
        v = px * sin_a + py * cos_a
        vert.co = Vector((x, y, base_z)) + along * u + across * v + normal * pz
    return verts


def gravel_bed(bm, ramp):
    """The exact flush box or wedge: tile walls stay unbevelled."""
    if ramp:
        # Same slope as every other ramp, so they meet without a step.
        flush_wedge(bm)
    else:
        party_style.add_box(bm, (-0.5, -0.5, 0.0), (0.5, 0.5, GRAVEL_BED_TOP))


def restyle_gravel(prefix, ramp=False):
    obj = bpy.data.objects[f"{prefix}_Base"]
    bm = bmesh.new()
    gravel_bed(bm, ramp)
    planar_uvs(bm)
    write_mesh(obj, bm, smooth=False, weighted=False)

    for suffix, pebbles in (("Pieces_Light", GRAVEL_LIGHT), ("Pieces_Dark", GRAVEL_DARK)):
        obj = bpy.data.objects[f"{prefix}_{suffix}"]
        bm = bmesh.new()
        for x, y, rx, ry, angle in pebbles:
            if ramp:
                bed = ramp_height(x, y)
                # Pebbles stay off the thin toe.
                if bed < 0.08:
                    continue
                verts = add_pebble(
                    bm, x, y, rx, ry, angle, bed, GRAVEL_RELIEF,
                    slope=RAMP_SLOPE,
                )
                # ...and below the crest.
                if max(vert.co.z for vert in verts) > TERRAIN_TOP - 0.01:
                    bmesh.ops.delete(bm, geom=verts, context="VERTS")
            else:
                add_pebble(bm, x, y, rx, ry, angle, GRAVEL_BED_TOP, GRAVEL_RELIEF)
        bm.normal_update()
        planar_uvs(bm)
        write_mesh(obj, bm, weighted=False)
    if not ramp:
        # Pole vertices land exactly on the tile top.
        for suffix in ("Pieces_Light", "Pieces_Dark"):
            mesh = bpy.data.objects[f"{prefix}_{suffix}"].data
            for vert in mesh.vertices:
                if abs(vert.co.z - TERRAIN_TOP) < 1e-5:
                    vert.co.z = TERRAIN_TOP
            mesh.update()


def restyle_block_gravel():
    restyle_gravel("Block_Gravel")


def restyle_block_gravel_angle():
    restyle_gravel("Block_Gravel_Angle", ramp=True)


# ---------------------------------------------------------- stone walkway
# Chunky stepping slabs. Each slab sits a hair inside the tile so walkway
# tiles meet with a joint like any other slab. (x0, y0, x1, y1, object)
WALK_STONE_HEIGHT = 0.064
WALK_STONE_GAP = 0.012
WALK_STONES = [
    (-0.5, -0.5, -0.04, -0.166, "StoneWalkway_StonesLight"),
    (-0.04, -0.5, 0.5, -0.166, "StoneWalkway_StonesMid"),
    (-0.5, -0.166, 0.04, 0.166, "StoneWalkway_StonesMid"),
    (0.04, -0.166, 0.5, 0.166, "StoneWalkway_StonesWarm"),
    (-0.5, 0.166, -0.02, 0.5, "StoneWalkway_StonesWarm"),
    (-0.02, 0.166, 0.5, 0.5, "StoneWalkway_StonesMid"),
]
# Slight height differences keep the slabs from reading as one sheet.
WALK_STONE_HEIGHTS = {
    "StoneWalkway_StonesLight": 0.058,
    "StoneWalkway_StonesMid": 0.064,
    "StoneWalkway_StonesWarm": 0.061,
}


def restyle_stone_walkway():
    meshes = {name: bmesh.new() for name in WALK_STONE_HEIGHTS}
    for x0, y0, x1, y1, name in WALK_STONES:
        low = [x0, y0]
        high = [x1, y1]
        for axis in (0, 1):
            low[axis] += WALK_STONE_GAP / 2
            high[axis] -= WALK_STONE_GAP / 2
        # Snap the outer slab faces back onto the tile edge: neighbouring
        # walkway tiles share the joint width between them.
        for axis in (0, 1):
            if low[axis] < -0.5 + WALK_STONE_GAP:
                low[axis] = -0.5 + WALK_STONE_GAP / 2
            if high[axis] > 0.5 - WALK_STONE_GAP:
                high[axis] = 0.5 - WALK_STONE_GAP / 2
        party_style.add_box(
            meshes[name],
            (low[0], low[1], 0.0),
            (high[0], high[1], WALK_STONE_HEIGHTS[name]),
            radius=0.03,
            segments=2,
            sharp_sides=("-z",),
        )
    for name, bm in meshes.items():
        bm.normal_update()
        delete_bottom_faces(bm)
        # Keep the exported footprint on the tile edges.
        for vert in bm.verts:
            for axis in (0, 1):
                if abs(abs(vert.co[axis]) - (0.5 - WALK_STONE_GAP / 2)) < 1e-6:
                    vert.co[axis] = math.copysign(0.5, vert.co[axis])
        planar_uvs(bm)
        write_mesh(bpy.data.objects[name], bm)


# --------------------------------------------------------- wooden walkway
# Six chunky planks across the walk, alternating warm and light, so a run
# of tiles keeps alternating across the tile edge.
WALK_PLANK_COUNT = 6
WALK_PLANK_GAP = 0.022
WALK_PLANK_HALF_LENGTH = 0.43
WALK_PLANK_THICKNESS = 0.09
WALK_PEG_X = 0.36
WALK_PEG_RADIUS = 0.026
WALK_PEG_RISE = 0.004


def plank_uvs(bm, faces, grain_axis, density=2.0):
    layer = bm.loops.layers.uv.verify()
    for face in faces:
        normal_axis = max(range(3), key=lambda axis: abs(face.normal[axis]))
        in_plane = [axis for axis in range(3) if axis != normal_axis]
        if grain_axis in in_plane:
            u_axis = grain_axis
            v_axis = next(axis for axis in in_plane if axis != grain_axis)
        else:
            u_axis, v_axis = in_plane
        for loop in face.loops:
            loop[layer].uv = (
                loop.vert.co[u_axis] * density,
                loop.vert.co[v_axis] * density,
            )


def add_dome(bm, x, y, z, radius, rise, segments=8, tilt=0.0):
    """A low domed nail head: a base ring, a shoulder ring and a top point.

    `tilt` follows a sloped plank: the dome leans with dz/dy.
    """
    rings = ((1.0, -0.4), (1.0, 0.25), (0.62, 0.85))
    ring_verts = []
    for scale, height in rings:
        ring = []
        for step in range(segments):
            angle = math.tau * step / segments
            dx = math.cos(angle) * radius * scale
            dy = math.sin(angle) * radius * scale
            ring.append(bm.verts.new((x + dx, y + dy, z + height * rise + tilt * dy)))
        ring_verts.append(ring)
    top = bm.verts.new((x, y, z + rise))
    for lower, upper in zip(ring_verts, ring_verts[1:]):
        for step in range(segments):
            nxt = (step + 1) % segments
            bm.faces.new([lower[step], lower[nxt], upper[nxt], upper[step]])
    last = ring_verts[-1]
    for step in range(segments):
        bm.faces.new([last[step], last[(step + 1) % segments], top])
    return top


def restyle_wooden_walkway():
    pitch = 1.0 / WALK_PLANK_COUNT
    width = pitch - WALK_PLANK_GAP
    planks = {"WoodenWalkway_PlanksWarm": bmesh.new(), "WoodenWalkway_PlanksLight": bmesh.new()}
    pegs = bmesh.new()
    for index in range(WALK_PLANK_COUNT):
        centre = -0.5 + pitch * (index + 0.5)
        name = "WoodenWalkway_PlanksWarm" if index % 2 == 0 else "WoodenWalkway_PlanksLight"
        bm = planks[name]
        # Slight length variation per plank, like hand-cut boards.
        trim = (0.0, 0.012, 0.004, 0.016, 0.008, 0.0)[index]
        faces = party_style.add_box(
            bm,
            (-WALK_PLANK_HALF_LENGTH + trim, centre - width / 2, 0.0),
            (WALK_PLANK_HALF_LENGTH - trim * 0.5, centre + width / 2, WALK_PLANK_THICKNESS),
            radius=0.035,
            segments=2,
            sharp_sides=("-z",),
        )
        plank_uvs(bm, faces, grain_axis=0)
        for side in (-1, 1):
            add_dome(
                pegs,
                side * WALK_PEG_X,
                centre,
                WALK_PLANK_THICKNESS,
                WALK_PEG_RADIUS,
                WALK_PEG_RISE + 0.004,
            )
    for name, bm in planks.items():
        bm.normal_update()
        delete_bottom_faces(bm)
        write_mesh(bpy.data.objects[name], bm)
    pegs.normal_update()
    planar_uvs(pegs)
    write_mesh(bpy.data.objects["WoodenWalkway_Pegs"], pegs, weighted=False)


# -------------------------------------------------------------- bridge
# A low arched footbridge: seven chunky planks on two arched stringers.
BRIDGE_TOP = 0.347
BRIDGE_ARCH = 0.74
BRIDGE_PLANK_THICKNESS = 0.085
BRIDGE_PLANK_HALF_LENGTH = 0.42
BRIDGE_PLANK_CENTRES = (-0.428, -0.285, -0.143, 0.0, 0.143, 0.285, 0.428)
BRIDGE_PLANK_WIDTH = 0.128
# Structural timber is at least 0.12 thick (GAME_ART.md).
BRIDGE_STRINGER_X = (0.285, 0.41)
BRIDGE_STRINGER_DEPTH = 0.13
BRIDGE_STRINGER_STEPS = 16


def bridge_top(y):
    return BRIDGE_TOP - BRIDGE_ARCH * y * y


def add_arched_plank(bm, centre):
    """A plank tilted to the arch, its middle on the deck line."""
    half = BRIDGE_PLANK_WIDTH / 2
    faces = party_style.add_box(
        bm,
        (-BRIDGE_PLANK_HALF_LENGTH, -half, -BRIDGE_PLANK_THICKNESS),
        (BRIDGE_PLANK_HALF_LENGTH, half, 0.0),
        radius=0.032,
        segments=2,
    )
    plank_uvs(bm, faces, grain_axis=0)
    slope = -2 * BRIDGE_ARCH * centre
    angle = math.atan(slope)
    verts = {vert for face in faces for vert in face.verts}
    cos_a, sin_a = math.cos(angle), math.sin(angle)
    for vert in verts:
        y, z = vert.co.y, vert.co.z
        vert.co.y = centre + y * cos_a - z * sin_a
        vert.co.z = bridge_top(centre) + y * sin_a + z * cos_a
    return faces


def add_stringer(bm, x0, x1):
    """A beam that follows the arch under the planks and lands on the ground."""
    rows = []
    for step in range(BRIDGE_STRINGER_STEPS + 1):
        y = -0.495 + 0.99 * step / BRIDGE_STRINGER_STEPS
        top = bridge_top(y) - BRIDGE_PLANK_THICKNESS + 0.01
        bottom = max(0.0, top - BRIDGE_STRINGER_DEPTH)
        rows.append(
            [
                bm.verts.new((x0, y, bottom)),
                bm.verts.new((x1, y, bottom)),
                bm.verts.new((x1, y, top)),
                bm.verts.new((x0, y, top)),
            ]
        )
    for a, b in zip(rows, rows[1:]):
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new([a[i], a[j], b[j], b[i]])
    bm.faces.new(list(reversed(rows[0])))
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.normal_update()
    # Round the top and end edges; the underside stays flat on the ground.
    created = [f for row in rows for v in row for f in v.link_faces]
    bottom = {face for face in created if face.normal.z < -0.5}
    edges = {
        edge
        for face in set(created)
        for edge in face.edges
        if len(edge.link_faces) == 2
        and not any(linked in bottom for linked in edge.link_faces)
        and edge.link_faces[0].normal.angle(edge.link_faces[1].normal, 0.0)
        > math.radians(30)
    }
    bmesh.ops.bevel(
        bm,
        geom=list(edges),
        offset=0.03,
        offset_type="OFFSET",
        segments=2,
        profile=0.5,
        affect="EDGES",
        clamp_overlap=True,
    )
    bm.normal_update()


def restyle_bridge():
    light = bmesh.new()
    warm = bmesh.new()
    for index, centre in enumerate(BRIDGE_PLANK_CENTRES):
        add_arched_plank(light if index % 2 == 0 else warm, centre)
    for name, bm in (
        ("SmallWoodenBridge_PlanksLight", light),
        ("SmallWoodenBridge_PlanksWarm", warm),
    ):
        bm.normal_update()
        write_mesh(bpy.data.objects[name], bm)

    stringers = bmesh.new()
    for sign in (-1, 1):
        x0, x1 = sorted((sign * BRIDGE_STRINGER_X[0], sign * BRIDGE_STRINGER_X[1]))
        add_stringer(stringers, x0, x1)
    obj = bpy.data.objects["SmallWoodenBridge_Stringers"]
    write_mesh(obj, stringers)

    pegs = bmesh.new()
    for y in (BRIDGE_PLANK_CENTRES[0], BRIDGE_PLANK_CENTRES[-1]):
        for x in (-0.35, 0.35):
            add_dome(
                pegs,
                x,
                y,
                bridge_top(y),
                0.03,
                0.016,
                tilt=-2 * BRIDGE_ARCH * y,
            )
    pegs.normal_update()
    planar_uvs(pegs)
    write_mesh(bpy.data.objects["SmallWoodenBridge_Pegs"], pegs, weighted=False)


# ------------------------------------------------------------------ mulch
# A mulch model is one tile of mulch: a low bed with pieces lying on it.
# The pieces are laid out in mulch_layouts.py. The model keeps its original
# footprint, a third of a tile, and world heights. The game draws the bed
# itself, shaped to the neighbouring tiles, and scales the pieces back up
# onto it (entities/raisedBed/mulchPatchGeometry).
MULCH_MODEL_SCALE = 1 / 3
# Every piece vertex carries its piece's centre as UV, in tile units from
# 0 to 1, so the game can tell the pieces apart and drop whole pieces at an
# open side. Bed vertices carry this UV instead.
MULCH_BED_UV = (2.0, 2.0)
MULCH_BED_CORNER = 0.15


def add_mulch_faces(bm, colour_layer, uv_layer, verts, faces, albedo, uv):
    created = [
        bm.verts.new((x * MULCH_MODEL_SCALE, y * MULCH_MODEL_SCALE, z))
        for x, y, z in verts
    ]
    for vert in created:
        vert[colour_layer] = (*albedo, 1.0)
    for face in faces:
        new_face = bm.faces.new([created[index] for index in face])
        new_face.smooth = True
        for loop in new_face.loops:
            loop[uv_layer].uv = uv


def add_mulch_bed(bm, colour_layer, uv_layer, albedo):
    """The bed as a rounded pad, for the model on its own."""
    outline = []
    inner = 0.5 - MULCH_BED_CORNER
    for quarter in range(4):
        for step in range(3):
            angle = math.radians(quarter * 90 + step * 45)
            centre_angle = math.radians(quarter * 90 + 45)
            outline.append(
                (
                    math.copysign(inner, math.cos(centre_angle))
                    + math.cos(angle) * MULCH_BED_CORNER,
                    math.copysign(inner, math.sin(centre_angle))
                    + math.sin(angle) * MULCH_BED_CORNER,
                )
            )
    count = len(outline)
    verts = [(x, y, 0.0) for x, y in outline]
    verts += [(x, y, mulch_layouts.BED_TOP) for x, y in outline]
    faces = [
        (i, (i + 1) % count, count + (i + 1) % count, count + i) for i in range(count)
    ]
    faces.append(tuple(range(count, 2 * count)))
    add_mulch_faces(bm, colour_layer, uv_layer, verts, faces, albedo, MULCH_BED_UV)


def restyle_mulch(object_name, role):
    """One vertex-coloured mesh: the bed and every piece of the layout."""
    core, seam, triangles = mulch_layouts.check_layout(role)
    print(f"  {role}: {core} core + {seam} seam pieces, {triangles} triangles")
    tones = {
        name: party_style.screen_to_albedo(value)
        for name, value in mulch_layouts.TONES[role].items()
    }
    obj = bpy.data.objects[object_name]
    bm = bmesh.new()
    colour_layer = bm.verts.layers.float_color.new("Color")
    uv_layer = bm.loops.layers.uv.verify()
    add_mulch_bed(bm, colour_layer, uv_layer, tones["bed"])
    for piece in mulch_layouts.LAYOUTS[role]():
        centre_x, centre_y = piece["centre"]
        add_mulch_faces(
            bm,
            colour_layer,
            uv_layer,
            piece["verts"],
            piece["faces"],
            tones[piece["tone"]],
            (centre_x + 0.5, centre_y + 0.5),
        )
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    # A flat piece has no inside to tell which way its face looks, and no
    # piece has an underside. A face left looking down is lit from below
    # and takes the cool shade tint, which shows as grey litter.
    bm.normal_update()
    down = [face for face in bm.faces if face.normal.z < -0.0001]
    if down:
        bmesh.ops.reverse_faces(bm, faces=down)
    # Every piece is smooth all over: a chip's rim and a lock's ridge round
    # over and a stalk is one flat face, so no edge is marked sharp.
    party_style.replace_mesh(obj, bm, weighted_normals=False)
    obj.data.update()

    # The colours are per vertex; the material only carries the roughness.
    material = obj.data.materials[0]
    party_style.set_flat_colour(material, (1, 1, 1), SCREEN[role][1])
    nodes = material.node_tree.nodes
    vertex_colour = next((node for node in nodes if node.type == "VERTEX_COLOR"), None)
    if vertex_colour is None:
        vertex_colour = nodes.new("ShaderNodeVertexColor")
    vertex_colour.layer_name = "Color"
    material.node_tree.links.new(
        vertex_colour.outputs["Color"],
        party_style.principled(material).inputs["Base Color"],
    )


# -------------------------------------------------------------- hay bale
BALE_HALF = (0.185, 0.39)
BALE_HEIGHT = 0.35
BALE_RADIUS = 0.07
BALE_TWINE_Y = (-0.19, 0.19)
BALE_TWINE_HALF_WIDTH = 0.022
BALE_TWINE_RISE = 0.012


def restyle_bale():
    obj = bpy.data.objects["BaleHey"]
    bm = bmesh.new()
    party_style.add_box(
        bm,
        (-BALE_HALF[0], -BALE_HALF[1], 0.005),
        (BALE_HALF[0], BALE_HALF[1], BALE_HEIGHT),
        radius=BALE_RADIUS,
        segments=3,
    )
    # Two twine bands: slightly proud, rounded loops around the bale.
    for y in BALE_TWINE_Y:
        party_style.add_box(
            bm,
            (-BALE_HALF[0] - BALE_TWINE_RISE, y - BALE_TWINE_HALF_WIDTH, 0.005 - 0.0),
            (BALE_HALF[0] + BALE_TWINE_RISE, y + BALE_TWINE_HALF_WIDTH, BALE_HEIGHT + BALE_TWINE_RISE),
            radius=BALE_RADIUS + BALE_TWINE_RISE * 0.5,
            segments=3,
        )
    bm.normal_update()
    planar_uvs(bm)
    write_mesh(obj, bm)


# ---------------------------------------------------------- ground cube
def restyle_ground_environment():
    """The unused preview cube: a rounded grass cube with its tuft.

    The cube (2 units in its own space, scaled by 0.5) gets the 0.07 terrain
    bevel. The tuft had no material, so the loader drew it in its default
    white with metalness 1; it shares the cube's grass material.
    """
    cube = bpy.data.objects["Gound Cube"]
    bm = bmesh.new()
    party_style.add_box(bm, (-1.0, -1.0, -1.0), (1.0, 1.0, 1.0), radius=0.14, segments=3)
    planar_uvs(bm, scale=0.5)
    write_mesh(cube, bm)
    tuft = bpy.data.objects["Grass 1"]
    tuft.data.materials.clear()
    tuft.data.materials.append(bpy.data.materials["Material.Grass"])
    for polygon in tuft.data.polygons:
        polygon.use_smooth = True


RESTYLERS = {
    "BlockStone.blend": lambda: build_stone_floor("Block_Stone"),
    "BlockStoneAngle.blend": lambda: build_stone_floor("Block_Stone_Angle", ramp=True),
    "BlockStoneStairs.blend": restyle_stone_stairs,
    "BlockStoneStairsCorner.blend": restyle_stone_stairs_corner,
    "BlockPolishedStone.blend": restyle_polished_block,
    "BlockPolishedStoneAngle.blend": restyle_polished_angle,
    "BlockPolishedStoneStairs.blend": restyle_polished_stairs,
    "BlockPolishedStoneStairsCorner.blend": restyle_polished_stairs_corner,
    "BlockGravel.blend": restyle_block_gravel,
    "BlockGravelAngle.blend": restyle_block_gravel_angle,
    "BlockSand.blend": lambda: restyle_sand("Block Sand 1", wedge=False),
    "BlockSandAngle.blend": lambda: restyle_sand("Block Sand Angle 1", wedge=True),
    "StoneWalkway.blend": restyle_stone_walkway,
    "WoodenWalkway.blend": restyle_wooden_walkway,
    "SmallWoodenBridge.blend": restyle_bridge,
    "MulchCoconut.blend": lambda: restyle_mulch("Mulch Coconut", "mulch_coconut"),
    "MulchHey.blend": lambda: restyle_mulch("Mulch Hey", "mulch_hay"),
    "MulchWood.blend": lambda: restyle_mulch("Mulch Wood", "mulch_wood"),
    "BaleHey.blend": restyle_bale,
    "GroundEnvironment.blend": restyle_ground_environment,
}


def report():
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            print(
                f"  {obj.name}: {party_style.evaluated_triangles(obj)} tris,"
                f" dims {tuple(round(d, 3) for d in obj.dimensions)}"
            )


def main():
    args = parse_args()
    wanted = {f"{name}.blend" for name in args.asset}
    for file_name in RESTYLERS:
        if wanted and file_name not in wanted:
            continue
        path = ASSETS_DIR / file_name
        bpy.ops.wm.open_mainfile(filepath=str(path))
        print(f"Restyling {file_name}")
        apply_palette(file_name)
        RESTYLERS[file_name]()
        report()
        bpy.ops.wm.save_mainfile(filepath=str(path))
        backup = path.with_suffix(".blend1")
        if backup.exists():
            backup.unlink()


if __name__ == "__main__":
    main()
