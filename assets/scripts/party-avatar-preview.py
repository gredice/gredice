"""Contact sheet of a garden avatar: its profile portrait next to the figure
in several views and code poses, rendered in Blender.

A quick look while designing (GAME_ART.md, "Avatar"); the game renderer's
captures (`apps/garden/playwright.garden-avatars.config.ts`) are the final
check. Colours are shown as the on-screen colour of a sunlit face, from the
game camera's 32 degree elevation with the key light at the viewer's upper
left.

    /Applications/Blender.app/Contents/MacOS/Blender -b \\
        --python assets/scripts/party-avatar-preview.py -- \\
        --asset FarmerFemaleAvatar --out /tmp/farmerka.png [--views review]

Options:
    --asset Name   the avatar; its design module names the portrait (`PORTRAIT`)
    --blend PATH   the built file (default assets/game-assets/<Name>.blend)
    --out PATH     the PNG to write (required)
    --views NAME   review (default: portrait, four turns, walk, seated,
                   crouch), turn, poses or face (close-ups)
    --engine NAME  cycles (default: CPU, about 20 s, never waits on a busy
                   GPU) or eevee
"""

import argparse
import importlib
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.dont_write_bytecode = True
SCRIPTS = Path(__file__).resolve().parent
REPO = SCRIPTS.parents[1]
sys.path.insert(0, str(SCRIPTS))

import party_style  # noqa: E402
from party_animals import kit  # noqa: E402
from party_avatars import figure  # noqa: E402

PORTRAITS = REPO / "packages" / "ui" / "src" / "Avatar" / "assets"
VIEWS = {
    "review": [("portrait", None, None), ("front", 0, "idle"), ("three-quarter", -38, "idle"),
               ("side", -90, "idle"), ("back", 180, "idle"), ("walk", -38, "walk +"), ("seated", -38, "seated"),
               ("crouch", -38, "crouch")],
    "turn": [("front", 0, "idle"), ("three-quarter", -38, "idle"), ("side", -90, "idle"),
             ("back three-quarter", -142, "idle"), ("back", 180, "idle")],
    "poses": [("walk", -38, "walk +"), ("walk", 38, "walk -"), ("in the air", -38, "in the air"),
              ("crouch", -38, "crouch"), ("seated", -38, "seated"), ("look down", -38, "look down"),
              ("look up", 38, "look up"), ("rest", -38, "rest")],
    "face": [("portrait", None, None), ("front", 0, "idle"), ("three-quarter", -38, "idle"),
             ("three-quarter right", 38, "idle")],
}


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--asset", required=True)
    parser.add_argument("--blend")
    parser.add_argument("--out", required=True)
    parser.add_argument("--views", default="review", choices=sorted(VIEWS))
    parser.add_argument("--engine", default="cycles", choices=("eevee", "cycles"))
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    return parser.parse_args(argv)


def framing(prefix, close):
    """Camera target height and ortho scale. Two-legged figures share fixed
    framing (so their sheets compare); flyers and crawlers are framed on
    their own bounds."""
    meshes = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith(prefix)]
    corners = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    bottom, top = min(c.z for c in corners), max(c.z for c in corners)
    width = max(c.x for c in corners) - min(c.x for c in corners)
    if bpy.data.objects.get(prefix + "ArmPivot_L") is not None:
        return (1.72, 1.45) if close else (1.16, 2.95)
    size = max(top - bottom, width, 0.6)
    if close:
        return top - 0.35 * (top - bottom), max(0.9, size * 0.75)
    return (top + bottom) / 2, max(1.4, size * 1.35)


def look_along(obj, direction):
    obj.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()


def stage(scene, close, engine, framing):
    """Ground, sky, sun and an orthographic camera at the game's elevation."""
    for mat in bpy.data.materials:
        shader = party_style.principled(mat)
        if shader is None:
            continue
        albedo = tuple(shader.inputs["Base Color"].default_value[:3])
        shown = party_style.hex_to_linear(party_style.albedo_to_screen(albedo))
        shader.inputs["Base Color"].default_value = (*[c * 0.86 for c in shown], 1.0)

    mesh = bpy.data.meshes.new("PreviewGround")
    mesh.from_pydata([(-40, -40, 0), (40, -40, 0), (40, 40, 0), (-40, 40, 0)], [], [(0, 1, 2, 3)])
    ground = bpy.data.objects.new("PreviewGround", mesh)
    scene.collection.objects.link(ground)
    grass = bpy.data.materials.new("PreviewGrass")
    if grass.node_tree is None:
        grass.use_nodes = True
    party_style.principled(grass).inputs["Base Color"].default_value = (
        *[c * 0.86 for c in party_style.hex_to_linear("#7bd03a")], 1.0)
    party_style.principled(grass).inputs["Roughness"].default_value = 0.8
    mesh.materials.append(grass)

    world = bpy.data.worlds.new("PreviewSky")
    world.use_nodes = True
    background = world.node_tree.nodes["Background"]
    background.inputs[0].default_value = (0.72, 0.8, 1.0, 1.0)
    background.inputs[1].default_value = 0.42
    scene.world = world
    sun = bpy.data.objects.new("PreviewSun", bpy.data.lights.new("PreviewSun", "SUN"))
    sun.data.energy = 2.1
    sun.data.angle = math.radians(6)
    sun.data.color = (1.0, 0.96, 0.92)
    scene.collection.objects.link(sun)
    look_along(sun, -Vector((0.55, 0.62, 0.86)).normalized())

    camera = bpy.data.objects.new("PreviewCamera", bpy.data.cameras.new("PreviewCamera"))
    camera.data.type = "ORTHO"
    look, scale = framing
    camera.data.ortho_scale = scale
    scene.collection.objects.link(camera)
    scene.camera = camera
    elevation = math.radians(32.0)
    to_camera = Vector((0.0, math.cos(elevation), math.sin(elevation)))
    look_along(camera, -to_camera)
    camera.location = Vector((0.0, 0.0, look)) + to_camera * 12

    if engine == "cycles":
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = 24
        scene.cycles.use_denoising = True
        scene.cycles.max_bounces = 3
    else:
        scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.render.image_settings.file_format = "PNG"
    try:
        scene.eevee.taa_render_samples = 32
        scene.eevee.use_shadows = True
    except AttributeError:
        pass


def portrait_tile(path, width, height):
    """The profile portrait, fitted into a tile on the sky colour."""
    tile = np.ones((height, width, 4), dtype=np.float32)
    tile[..., :3] = (0.86, 0.9, 0.98)
    if not path.exists():
        print(f"No portrait at {path}")
        return tile
    image = bpy.data.images.load(str(path))
    side = min(width, height)
    image.scale(side, side)
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(side, side, 4)
    bpy.data.images.remove(image)
    y0, x0 = (height - side) // 2, (width - side) // 2
    alpha = pixels[..., 3:4]
    region = tile[y0:y0 + side, x0:x0 + side]
    region[..., :3] = pixels[..., :3] * alpha + region[..., :3] * (1 - alpha)
    return tile


def main():
    args = parse_args()
    module = importlib.import_module(f"party_avatars.{args.asset.lower()}")
    blend = Path(args.blend) if args.blend else REPO / "assets" / "game-assets" / f"{args.asset}.blend"
    bpy.ops.wm.open_mainfile(filepath=str(blend))
    scene = bpy.context.scene
    views = VIEWS[args.views]
    close = args.views == "face"
    width, height = (420, 420) if close else (440, 560)
    scene.render.resolution_x, scene.render.resolution_y = width, height
    prefix = module.PREFIX
    stage(scene, close, args.engine, framing(prefix, close))

    root = bpy.data.objects[prefix + "Root"]
    rest = {o.name: o.matrix_basis.copy() for o in bpy.data.objects}
    # flyers and crawlers name their own motion extremes (`figure.flyer_poses`)
    poses = module.poses() if hasattr(module, "poses") else figure.poses(prefix)
    portrait = PORTRAITS / f"{getattr(module, 'PORTRAIT', 'farmer-male')}.webp"
    out = Path(args.out)
    tiles = []
    for index, (_, yaw, pose) in enumerate(views):
        if pose is None:
            tiles.append(portrait_tile(portrait, width, height))
            continue
        for obj in bpy.data.objects:
            if obj.name in rest:
                obj.matrix_basis = rest[obj.name]
        kit.apply_pose(poses[pose])
        root.rotation_euler = (0.0, 0.0, math.radians(yaw))
        bpy.context.view_layer.update()
        path = out.with_name(f"{out.stem}-tile{index}.png")
        scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(str(path))
        tiles.append(np.array(image.pixels[:], dtype=np.float32).reshape(height, width, 4))
        bpy.data.images.remove(image)
        path.unlink()

    columns = 4 if len(tiles) > 4 else len(tiles)
    rows = math.ceil(len(tiles) / columns)
    sheet = np.ones((rows * height, columns * width, 4), dtype=np.float32)
    for index, tile in enumerate(tiles):
        row, column = divmod(index, columns)
        y0 = (rows - 1 - row) * height
        sheet[y0:y0 + height, column * width:(column + 1) * width] = tile
    result = bpy.data.images.new("PreviewSheet", columns * width, rows * height, alpha=True)
    result.pixels = sheet.ravel()
    result.filepath_raw = str(out)
    result.file_format = "PNG"
    result.save()
    print(f"Wrote {out}")


if __name__ == "__main__":
    main()
