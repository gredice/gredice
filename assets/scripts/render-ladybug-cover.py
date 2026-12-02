#!/usr/bin/env python3
"""Render the ladybug's picture for the public animal directory.

The picture is `apps/www/public/assets/environment-animals/Ladybug.webp`,
the ladybug's `image.cover` in
`packages/storage/src/data/environmentAnimalDirectory.ts`. It shows the
party-style ladybug from `assets/game-assets/Ladybug.blend` (the source of
`apps/garden/public/assets/models/Ladybug.glb`) the way the game shows it at
rest. Run it from the repository root:

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \\
        --python assets/scripts/render-ladybug-cover.py

The defaults read the .blend and write the public WebP; `--input` and
`--output` change them. The script only reads the .blend and never saves it.
Run twice with the same Blender (5.3) on the same machine, it writes the
same bytes: EEVEE takes a fixed number of samples and nothing is random.
Blender writes the WebP itself (quality 90, with alpha); its only extra
chunk is Blender's fixed sRGB ICC profile, with no date or other metadata.
Compare two runs with `shasum -a 256`.

What it matches in the game:

- Model and pose: the rig at rest, and the underwings hidden, as
  `updateLadybugRig` hides them until the ladybug opens its shell
  (`packages/game/src/entities/ladybugs/Ladybugs.tsx`).
- Materials: the albedo from the .blend, metalness 0 and the roughness the
  runtime sets by node name (`cloneLadybugMaterial`).
- Light: the midday frame of `packages/game/src/scene/gameArtStyle.ts`,
  with the same formulas as three.js: a key light (shadows keep 12% of it),
  the hemisphere fill and the ambient fill. The shade veil and the sky rim
  of the toy surface shader are rebuilt in the material nodes, and the
  picture uses Khronos PBR Neutral tone mapping like the game. The height
  gradient of that shader is left out: where a ladybug crawls it changes
  the side faces by less than about 7%.

What it changes for a close-up: the model is built for about 25 device
pixels at the default zoom. At 768 pixels the six-sided antenna stalks and
legs, the ball tips and feet, and the outlines of the head, eyes and spots
show their corners. This render alone gives every drawn mesh a Subdivision
Surface modifier (two levels), with the shell halves' rims creased at the
seam so the halves still meet in a fine line. Nothing is saved.

Framing follows the block covers (`blocks-snapshots.specgen.tsx` in
`apps/www/generate`): a transparent square with the subject centred and its
longer side at 90% of the square. The camera is orthographic, a little lower than
the game camera and turned toward the face, so the face and the spotted
shell both read; the key comes from the camera's upper left as in the game.
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

SCRIPTS = Path(__file__).resolve().parent
REPO = SCRIPTS.parent.parent
sys.path.insert(0, str(SCRIPTS))
sys.dont_write_bytecode = True

import party_style  # noqa: E402

DEFAULT_INPUT = REPO / "assets/game-assets/Ladybug.blend"
DEFAULT_OUTPUT = REPO / "apps/www/public/assets/environment-animals/Ladybug.webp"

SIZE = 768
# The subject's longer side as a share of the square (block covers: 576 of
# 640 pixels).
FILL = 0.9
SAMPLES = 64
WEBP_QUALITY = 90

# Camera: degrees above the ground and turned from the ladybug's front
# toward its right side (the face looks to the right of the picture).
CAMERA_ELEVATION = 30.0
CAMERA_TURN = 28.0
# Key light: turned from the camera toward its left, and the height of its
# unit direction (the game keeps it between 0.8 and 0.9).
KEY_TURN = 35.0
KEY_ELEVATION = 0.86
KEY_ANGLE = 4.0  # degrees; soft shadows like the game's filtered shadow map

# Midday light frame (gameArtStyle.ts, middayFrame and gameLightRig) and the
# midday sky (skyGradient.ts). Colours are on-screen sRGB like the game's.
KEY_COLOUR = "#fff3ef"
KEY_INTENSITY = 7.5
KEY_REFERENCE_ELEVATION = 0.95
KEY_LOW_ELEVATION_COMPENSATION = 0.6
SHADOW_INTENSITY = 0.88
SKY_COLOUR = "#a8c5ff"  # chroma.temperature(20000), the day hemisphere sky
SKY_TINT = ("#b8bcff", 0.4)
GROUND_COLOUR = "#f8dab8"
BACKGROUND = "#a4dcff"  # midday sky background, between its two day stops
GROUND_BACKGROUND = (0.42, 0.15)  # groundSkyScale, groundBackgroundWeight
HEMISPHERE_INTENSITY = 4.2
AMBIENT_COLOUR = "#c6c8ff"
AMBIENT_INTENSITY = 1.6

# Toy surface shader (skyRimShaderChunk.ts, gameShadeVeil by day).
SKY_RIM = 0.055
VEIL_COLOUR = "#6f78ff"
VEIL_TINT = (0.9, 0.87, 1.5)
VEIL_LIFT = 1.1
VEIL_STRENGTH = 0.03
VEIL_DIRECT = (0.12, 0.4)
VEIL_KEY_SHARE = (0.4, 1.0)
LUMA = (0.2126, 0.7152, 0.0722)

HIDDEN_AT_REST = ("Ladybug_Underwing_",)
SEAM_HALVES = ("Ladybug_Elytra_L", "Ladybug_Elytra_R")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    return parser.parse_args(argv)


def linear(hex_value: str) -> Vector:
    return Vector(party_style.hex_to_linear(hex_value))


def luma(colour: Vector) -> float:
    return sum(c * w for c, w in zip(colour, LUMA))


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = min(1.0, max(0.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3 - 2 * t)


def runtime_roughness(object_name: str) -> float:
    """`cloneLadybugMaterial`: glossy shell, spots and eyes, matte rest."""
    if any(part in object_name for part in ("Elytra", "Eye", "PronotumSpot")):
        return 0.35
    return 0.78


class LightRig:
    """The game's midday lights as three.js sees them (linear RGB)."""

    def __init__(self, key_direction: Vector):
        elevation = key_direction.z
        compensation = 1.0
        if elevation < KEY_REFERENCE_ELEVATION:
            compensation = (KEY_REFERENCE_ELEVATION / elevation) ** KEY_LOW_ELEVATION_COMPENSATION
        self.key_direction = key_direction.normalized()
        self.key_colour = linear(KEY_COLOUR)
        self.key_intensity = KEY_INTENSITY * compensation
        self.key = self.key_colour * self.key_intensity
        sky = linear(SKY_COLOUR).lerp(linear(SKY_TINT[0]), SKY_TINT[1])
        scale, weight = GROUND_BACKGROUND
        ground = linear(GROUND_COLOUR).lerp(linear(BACKGROUND) * scale, weight)
        self.sky = sky * HEMISPHERE_INTENSITY
        self.ground = ground * HEMISPHERE_INTENSITY
        self.ambient = linear(AMBIENT_COLOUR) * AMBIENT_INTENSITY
        self.veil_amount = smoothstep(*VEIL_KEY_SHARE, luma(self.key) / luma(self.sky))
        tint = Vector(VEIL_TINT)
        self.veil_tint = tint / luma(tint) * VEIL_LIFT
        self.veil_add = linear(VEIL_COLOUR) * (luma(self.sky) * VEIL_STRENGTH)


class Nodes:
    """Small helper to build a material node tree."""

    def __init__(self, material: bpy.types.Material):
        self.tree = material.node_tree
        self.tree.nodes.clear()

    def node(self, kind: str, **settings):
        node = self.tree.nodes.new(kind)
        for key, value in settings.items():
            setattr(node, key, value)
        return node

    def link(self, socket, target) -> None:
        self.tree.links.new(socket, target)

    def set(self, socket, value) -> None:
        if isinstance(value, bpy.types.NodeSocket):
            self.link(value, socket)
        else:
            socket.default_value = value

    def math(self, operation: str, a, b=0.0, c=0.0):
        node = self.node("ShaderNodeMath", operation=operation)
        for socket, value in zip(node.inputs, (a, b, c)):
            self.set(socket, value)
        return node.outputs[0]

    def vector(self, operation: str, a, b=None, scale=None):
        node = self.node("ShaderNodeVectorMath", operation=operation)
        self.set(node.inputs[0], a)
        if b is not None:
            self.set(node.inputs[1], b)
        if scale is not None:
            self.set(node.inputs["Scale"], scale)
        output = "Value" if operation == "DOT_PRODUCT" else "Vector"
        return node.outputs[output]

    def mix(self, factor, a, b):
        """mix(a, b, factor) on vectors."""
        node = self.node("ShaderNodeMix", data_type="VECTOR", factor_mode="UNIFORM")
        inputs = {socket.identifier: socket for socket in node.inputs}
        self.set(inputs["Factor_Float"], factor)
        self.set(inputs["A_Vector"], a)
        self.set(inputs["B_Vector"], b)
        return next(s for s in node.outputs if s.identifier == "Result_Vector")

    def smoothstep(self, edge0: float, edge1: float, x):
        node = self.node("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP", clamp=True)
        self.set(node.inputs["Value"], x)
        node.inputs["From Min"].default_value = edge0
        node.inputs["From Max"].default_value = edge1
        return node.outputs["Result"]


def build_game_material(material: bpy.types.Material, albedo: Vector, roughness: float, rig: LightRig) -> None:
    """Shade like the game's MeshStandardMaterial under the midday rig.

    Diffuse light is emitted: the key's diffuse share comes from a white
    Diffuse BSDF through Shader to RGB (so it carries the shadows), the
    hemisphere and ambient fill follow three.js, then the shade veil and the
    sky rim are added as the game's shader adds them. The key's specular
    comes from a black Principled BSDF with the runtime roughness.
    """
    n = Nodes(material)
    geometry = n.node("ShaderNodeNewGeometry")
    normal = geometry.outputs["Normal"]
    up = n.node("ShaderNodeSeparateXYZ")
    n.link(normal, up.inputs[0])
    normal_up = up.outputs["Z"]
    tint = tuple(albedo / math.pi)

    # hemisphere and ambient fill: indirect = irradiance * albedo / pi
    weight = n.math("MULTIPLY_ADD", normal_up, 0.5, 0.5)
    hemisphere = n.mix(weight, tuple(rig.ground), tuple(rig.sky))
    irradiance = n.vector("ADD", hemisphere, tuple(rig.ambient))
    indirect = n.vector("MULTIPLY", irradiance, tint)

    # key: shadows keep 1 - SHADOW_INTENSITY of the light
    diffuse = n.node("ShaderNodeBsdfDiffuse")
    diffuse.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    to_rgb = n.node("ShaderNodeShaderToRGB")
    n.link(diffuse.outputs["BSDF"], to_rgb.inputs["Shader"])
    facing_key = n.math("MAXIMUM", n.vector("DOT_PRODUCT", normal, tuple(rig.key_direction)), 0.0)
    unshadowed = n.vector("SCALE", tuple(rig.key / math.pi), scale=facing_key)
    key = n.mix(SHADOW_INTENSITY, unshadowed, to_rgb.outputs["Color"])
    direct = n.vector("MULTIPLY", key, tuple(albedo))

    # shade veil: faces the key does not reach get a cooler, lifted fill
    direct_luma = n.vector("DOT_PRODUCT", direct, LUMA)
    total_luma = n.math("ADD", direct_luma, n.vector("DOT_PRODUCT", indirect, LUMA))
    share = n.math("DIVIDE", direct_luma, n.math("MAXIMUM", total_luma, 0.0001))
    lit = n.smoothstep(*VEIL_DIRECT, share)
    shade = n.math("MULTIPLY_ADD", lit, -rig.veil_amount, rig.veil_amount)
    indirect = n.mix(shade, indirect, n.vector("MULTIPLY", indirect, tuple(rig.veil_tint)))
    indirect = n.vector("ADD", indirect, n.vector("SCALE", tuple(rig.veil_add), scale=shade))

    # sky rim on edges that face up and away from the camera
    facing = n.math("MAXIMUM", n.vector("DOT_PRODUCT", normal, geometry.outputs["Incoming"]), 0.0)
    rim = n.math("POWER", n.math("SUBTRACT", 1.0, facing), 3.0)
    rim = n.math("MULTIPLY", rim, n.smoothstep(0.0, 0.08, facing))
    rim = n.math("MULTIPLY", rim, n.smoothstep(-0.15, 0.65, normal_up))
    rim = n.math("MULTIPLY", rim, SKY_RIM)
    indirect = n.vector("ADD", indirect, n.vector("SCALE", tuple(rig.sky), scale=rim))

    emission = n.node("ShaderNodeEmission")
    emission.inputs["Strength"].default_value = 1.0
    n.link(n.vector("ADD", direct, indirect), emission.inputs["Color"])

    specular = n.node("ShaderNodeBsdfPrincipled")
    specular.inputs["Base Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    specular.inputs["Metallic"].default_value = 0.0
    specular.inputs["Roughness"].default_value = roughness
    specular.inputs["IOR"].default_value = 1.5

    shader = n.node("ShaderNodeAddShader")
    n.link(emission.outputs["Emission"], shader.inputs[0])
    n.link(specular.outputs["BSDF"], shader.inputs[1])
    output = n.node("ShaderNodeOutputMaterial", target="ALL")
    n.link(shader.outputs["Shader"], output.inputs["Surface"])


def albedo_of(material: bpy.types.Material) -> Vector:
    shader = party_style.principled(material)
    if shader is None:
        raise RuntimeError(f"{material.name}: no Principled BSDF")
    return Vector(shader.inputs["Base Color"].default_value[:3])


def crease_seam(obj: bpy.types.Object) -> None:
    """Keep a shell half's rim sharp where it meets the flat seam wall.

    Each half is closed by a flat wall on the seam (x = 0). Smoothed without
    a crease, the rim rounds off and the two halves part in a deep V.
    """
    mesh = obj.data
    to_world = obj.matrix_world
    on_seam = [abs((to_world @ v.co).x) < 0.01 for v in mesh.vertices]
    wall = [all(on_seam[i] for i in face.vertices) for face in mesh.polygons]
    faces_of_edge: dict[tuple[int, int], set[bool]] = {}
    for face, is_wall in zip(mesh.polygons, wall):
        for key in face.edge_keys:
            faces_of_edge.setdefault(key, set()).add(is_wall)
    crease = mesh.attributes.get("crease_edge") or mesh.attributes.new("crease_edge", "FLOAT", "EDGE")
    rim = 0
    for edge in mesh.edges:
        if faces_of_edge.get(edge.key) == {True, False}:
            crease.data[edge.index].value = 1.0
            rim += 1
    if rim == 0:
        raise RuntimeError(f"{obj.name}: no seam wall found")


def prepare_model(rig: LightRig) -> list[bpy.types.Object]:
    """Rest pose, runtime materials and visibility; returns the drawn meshes."""
    if bpy.data.objects.get("Ladybug_Root") is None:
        raise RuntimeError("Ladybug_Root is missing from the source asset.")
    drawn = []
    for obj in sorted(bpy.data.objects, key=lambda o: o.name):
        if obj.type != "MESH":
            continue
        if obj.name.startswith(HIDDEN_AT_REST):
            obj.hide_render = True
            continue
        if obj.name in SEAM_HALVES:
            crease_seam(obj)
        modifier = obj.modifiers.new("Cover Smooth", "SUBSURF")
        modifier.levels = 2
        modifier.render_levels = 2
        # one material per mesh, like the runtime's per-mesh clone
        for slot in obj.material_slots:
            source = slot.material
            clone = source.copy()
            clone.name = f"{source.name} ({obj.name})"
            build_game_material(clone, albedo_of(source), runtime_roughness(obj.name), rig)
            slot.link = "OBJECT"
            slot.material = clone
        drawn.append(obj)
    return drawn


def look_along(obj: bpy.types.Object, direction: Vector) -> None:
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def setup_scene() -> bpy.types.Scene:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = SAMPLES
    scene.eevee.use_raytracing = False
    scene.eevee.use_shadows = True
    scene.render.resolution_x = SIZE
    scene.render.resolution_y = SIZE
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.use_motion_blur = False
    scene.render.use_compositing = False
    scene.render.use_sequencer = False
    scene.display_settings.display_device = "sRGB"
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    scene.view_settings.use_curve_mapping = False

    # no world light: the fill is in the materials, as in three.js
    world = bpy.data.worlds.new("Ladybug Cover World")
    if world.node_tree is None:
        # Blender before 5.0 creates a world with its nodes switched off.
        world.use_nodes = True
    background = world.node_tree.nodes["Background"]
    background.inputs["Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    background.inputs["Strength"].default_value = 0.0
    scene.world = world
    for obj in list(bpy.data.objects):
        if obj.type in {"LIGHT", "CAMERA"}:
            bpy.data.objects.remove(obj)
    return scene


def camera_axes() -> tuple[Vector, Vector]:
    """Unit direction from the ladybug toward the camera, and toward the key.

    The ladybug faces -Y in Blender world (its root is turned 180 degrees)
    and its right side is -X.
    """
    turn = math.radians(CAMERA_TURN)
    elevation = math.radians(CAMERA_ELEVATION)
    horizontal = Vector((-math.sin(turn), -math.cos(turn), 0.0))
    to_camera = horizontal * math.cos(elevation) + Vector((0.0, 0.0, math.sin(elevation)))
    # the camera's left, seen from the camera looking at the ladybug
    left = Vector((0.0, 0.0, 1.0)).cross(-horizontal).normalized()
    key_turn = math.radians(KEY_TURN)
    key_horizontal = (horizontal * math.cos(key_turn) + left * math.sin(key_turn)).normalized()
    key = key_horizontal * math.sqrt(1 - KEY_ELEVATION**2) + Vector((0.0, 0.0, KEY_ELEVATION))
    return to_camera.normalized(), key.normalized()


def add_key(scene: bpy.types.Scene, rig: LightRig) -> None:
    data = bpy.data.lights.new("Ladybug Cover Key", "SUN")
    data.color = tuple(rig.key_colour)
    data.energy = rig.key_intensity
    data.angle = math.radians(KEY_ANGLE)
    data.use_shadow = True
    light = bpy.data.objects.new("Ladybug Cover Key", data)
    scene.collection.objects.link(light)
    look_along(light, -rig.key_direction)


def add_camera(scene: bpy.types.Scene, to_camera: Vector, meshes: list[bpy.types.Object]) -> None:
    """Orthographic camera, centred on the drawn mesh and fitted to FILL."""
    data = bpy.data.cameras.new("Ladybug Cover Camera")
    data.type = "ORTHO"
    camera = bpy.data.objects.new("Ladybug Cover Camera", data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    look_along(camera, -to_camera)
    camera.location = to_camera * 10.0
    bpy.context.view_layer.update()

    depsgraph = bpy.context.evaluated_depsgraph_get()
    to_view = camera.matrix_world.inverted()
    points = []
    for obj in meshes:
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        points.extend(to_view @ (evaluated.matrix_world @ v.co) for v in mesh.vertices)
        evaluated.to_mesh_clear()
    low = Vector((min(p.x for p in points), min(p.y for p in points)))
    high = Vector((max(p.x for p in points), max(p.y for p in points)))
    centre = (low + high) / 2
    camera.location = camera.matrix_world @ Vector((centre.x, centre.y, 0.0))
    data.ortho_scale = max(high.x - low.x, high.y - low.y) / FILL
    data.clip_start = 0.1
    data.clip_end = 30.0


def render_cover(input_path: Path, output_path: Path) -> None:
    bpy.ops.wm.open_mainfile(filepath=str(input_path.resolve()))
    scene = setup_scene()
    to_camera, key_direction = camera_axes()
    rig = LightRig(key_direction)
    meshes = prepare_model(rig)
    add_key(scene, rig)
    add_camera(scene, to_camera, meshes)

    settings = scene.render.image_settings
    settings.file_format = "WEBP"
    settings.color_mode = "RGBA"
    settings.color_depth = "8"
    settings.quality = WEBP_QUALITY
    scene.render.use_stamp = False
    output_path.parent.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(output_path.resolve())
    bpy.ops.render.render(write_still=True)


def main() -> None:
    args = parse_args()
    render_cover(args.input, args.output)


if __name__ == "__main__":
    main()
