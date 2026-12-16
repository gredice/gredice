"""Autumn garden props that stand in the meadow, built from scratch.

`party-pass-autumn.py` and `party-pass-harvest.py` call the builders here
for the twelve props redesigned on 2026-12-16: both leaf piles, the leaf
rake's pile, the two ornamental grasses, the acorns and conkers, the
stacked firewood, the hedgehog shelter, the bird feeder, the seed drying
rack and the garden brazier.

The game now draws lawns as a field of blades and crowns as folded leaves
(`enableGardenMeadow`, `enableGardenTreeDetails`, `enableGardenPlantDetails`).
These props use the same two pieces, authored here instead of swapped in at
runtime:

- `Model.leaf` is the folded broad leaf of
  `packages/game/src/scene/foliageLod.ts` (`broadLeafPoints`): one root,
  seven more rim points and a raised midrib, eight triangles, dark at the
  root and bright at the tip.
- `Model.blade` is a flat tapered grass blade that arches outward, dark at
  the root like the meadow's.

Both are single open faces: the bevel and 0.03 thickness rules of
GAME_ART.md do not apply to them, as they do not to the meadow. Their
materials are double-sided. Everything else is bevelled and at least 0.03
thick.

Every mesh has one material, vertex colours in `Color` and authored
normals: leaves and blades take normals that follow the mass they lie on,
so a heap shades as one soft form, and solid parts take area-weighted
normals, so bevelled faces stay flat. No part of a build is random at run
time: placements come from `Random(seed)`.

Units are game units, Z up, with the default camera at -X, +Y.
"""

import math
from random import Random

import bmesh
from mathutils import Matrix, Vector

import party_style

ROLES = {**party_style.SCREEN_ROLES, **party_style.SEASONAL_ROLES}
# Plate grey from GAME_ART.md: the warm dark neutral for painted metal.
ROLES["plate_grey"] = ("#938b82", 0.4)

UP = Vector((0.0, 0.0, 1.0))

SATIN = 0.55
MATTE = 0.8
GLOSS = 0.4


def albedo(role):
    """Linear albedo of a role, or of an albedo hex."""
    if role in ROLES:
        return Vector(party_style.screen_to_albedo(ROLES[role][0]))
    return Vector(party_style.hex_to_linear(role))


def tone(role, value=1.0, warm=0.0):
    """A role's albedo, lighter or darker, optionally pushed warmer."""
    colour = albedo(role) * value
    if warm:
        colour = Vector((colour.x * (1 + warm), colour.y, colour.z * (1 - warm)))
    return Vector([min(1.0, max(0.0, channel)) for channel in colour])


def mix(a, b, t):
    return a + (b - a) * t


def unique(items):
    """The items once each, in the order they first appear."""
    return list(dict.fromkeys(items))


def smooth(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


# The broad leaf of scene/foliageLod.ts: (along, side, lift, light).
LEAF_RIM = [
    (0.19, -0.64, 0.05, 0.82),
    (0.45, -0.91, 0.105, 0.98),
    (0.73, -0.68, 0.125, 1.07),
    (1.08, 0.08, 0.115, 1.32),
    (0.73, 0.63, 0.125, 0.94),
    (0.45, 0.86, 0.105, 0.83),
    (0.19, 0.63, 0.05, 0.72),
]
LEAF_RIB = (0.46, 0.0, 0.225, 1.27)
LEAF_ROOT_LIGHT = 0.62
LEAF_TIP_LIGHT = 1.32
# The tip shows the role a little lighter and the root falls to about 0.4
# of it, redder: the dark-root, bright-tip gradient of the runtime leaves.
LEAF_GAIN = 1.12
LEAF_ROOT_RED = 0.2


class Model:
    """One mesh: coloured faces, with authored normals for leaves and blades."""

    def __init__(self):
        self.bm = bmesh.new()
        self.colour = self.bm.loops.layers.float_color.new("Color")
        self.normals = {}

    # ------------------------------------------------------------ painting
    def paint(self, faces, colour):
        value = (*(albedo(colour) if isinstance(colour, str) else colour), 1.0)
        for face in faces:
            if not face.is_valid:
                continue
            face.material_index = 0
            face.smooth = True
            for loop in face.loops:
                loop[self.colour] = value
        return faces

    def paint_verts(self, faces, colour_at):
        """Per-vertex colour from `colour_at(position)`, blended over faces."""
        for face in faces:
            if not face.is_valid:
                continue
            face.material_index = 0
            face.smooth = True
            for loop in face.loops:
                loop[self.colour] = (*colour_at(loop.vert.co), 1.0)
        return faces

    # ------------------------------------------------------ leaves, blades
    def leaf(
        self, root, along, out, length, colour, half_width=0.36, fold=1.0,
        arch=0.0, value=1.0, shade_out=None, flip=False,
    ):
        """The folded broad leaf, from `root` toward `along`, face up `out`.

        `half_width` and the fold are fractions of `length`. `arch` bows the
        blade up along its length (down when negative). `shade_out` is the
        direction the leaf's normals lean to, for a leaf that lies on a
        larger mass; by default its own face.
        """
        bm = self.bm
        root = Vector(root)
        along = Vector(along).normalized()
        out = Vector(out)
        out = (out - along * out.dot(along)).normalized()
        across = out.cross(along)
        shade = (Vector(shade_out).normalized() if shade_out is not None else out)
        base = albedo(colour) if isinstance(colour, str) else Vector(colour)

        def point(t, side, lift, light):
            u = t / 1.08
            position = (
                root
                + along * t * length
                + across * side * half_width * length
                + out * (lift * fold * length + 4 * arch * u * (1 - u) * length)
            )
            vert = bm.verts.new(position)
            self.normals[vert] = (
                shade + across * side * 0.48 + along * (t * 0.65 - 0.38)
            ).normalized()
            level = light / LEAF_TIP_LIGHT * LEAF_GAIN * value
            red = 1 - LEAF_ROOT_RED * (1 - u)
            shown = Vector((base.x * level, base.y * level * red, base.z * level * red))
            return vert, shown

        points = [point(0.0, 0.0, -0.05, LEAF_ROOT_LIGHT)]
        points += [point(*entry) for entry in LEAF_RIM]
        rib = point(*LEAF_RIB)
        faces = []
        count = len(points)
        for index in range(count):
            a, b = points[index], points[(index + 1) % count]
            corners = (rib, b, a) if flip else (rib, a, b)
            face = bm.faces.new([corner[0] for corner in corners])
            face.smooth = True
            for loop, corner in zip(face.loops, corners):
                loop[self.colour] = (*[min(1.0, c) for c in corner[1]], 1.0)
            faces.append(face)
        return faces

    def blade(
        self, root, azimuth, apex, reach, width, colour, tip_colour=None,
        tip_height=None, steps=4, twist=0.0, root_value=0.6, value=1.0,
        taper=0.85, lean=0.35, under_value=0.9,
    ):
        """A flat grass blade from `root`, arching out along `azimuth`.

        It rises to `apex` over the root and ends `reach` away at
        `tip_height` (the apex itself by default, for an upright blade; lower
        for one that arches over and hangs). The middle line is a quadratic
        curve and the tip is one point; `taper` is the share of the width
        lost on the way there.

        The blade is two faces back to back, 0.003 apart, each wound to
        front its own side. A double-sided material turns the normal of a
        face seen from behind, which leaves an upright blade dark from half
        of the camera's rotations; with a face per side both carry their own
        normals, which lean up, so a clump is lit like the meadow around it
        from every side. Returns the faces and the tip position.
        """
        bm = self.bm
        root = Vector(root)
        outward = Vector((math.cos(azimuth), math.sin(azimuth), 0.0))
        side = Vector((-math.sin(azimuth), math.cos(azimuth), 0.0))
        base = albedo(colour) if isinstance(colour, str) else Vector(colour)
        tip_base = (
            base if tip_colour is None
            else albedo(tip_colour) if isinstance(tip_colour, str) else Vector(tip_colour)
        )
        tip_height = apex if tip_height is None else min(tip_height, apex)
        # The control height that puts the top of the curve at `apex`.
        control = apex + math.sqrt(max(0.0, apex * apex - apex * tip_height))
        middle = root + outward * reach * lean + UP * control
        end = root + outward * reach + UP * tip_height

        def centre(t):
            return root * (1 - t) ** 2 + middle * 2 * t * (1 - t) + end * t * t

        stations = []
        for step in range(steps + 1):
            t = step / steps
            here = centre(t)
            tangent = (centre(min(1.0, t + 0.01)) - centre(max(0.0, t - 0.01))).normalized()
            across = (side * math.cos(twist * t) + tangent.cross(side) * math.sin(twist * t)).normalized()
            # The upper face looks toward the clump at the root and up where
            # the blade arches over.
            upper = tangent.cross(across).normalized()
            half = width / 2 * (1 - taper * t ** 1.6)
            level = mix(root_value, 1.0, smooth(t * 1.25)) * value
            shown = mix(base, tip_base, smooth(t)) * level
            stations.append((here, across, upper, half, shown, step == steps))
        faces = []
        for facing, shade in ((1.0, 1.0), (-1.0, under_value)):
            rings = []
            for here, across, upper, half, shown, is_tip in stations:
                out = upper * facing
                normal = (Vector((out.x, out.y, 0.0)) * 0.7 + UP * 0.8 + out * 0.25).normalized()
                place = here + out * 0.0015
                if is_tip:
                    vert = bm.verts.new(place)
                    self.normals[vert] = normal
                    rings.append([(vert, shown * shade)])
                    continue
                ring = []
                for sign in (-1.0, 1.0):
                    vert = bm.verts.new(place + across * sign * half)
                    self.normals[vert] = (normal + across * sign * 0.18).normalized()
                    ring.append((vert, shown * shade))
                rings.append(ring)
            for lower, upper_ring in zip(rings, rings[1:]):
                corners = (
                    (lower[1], lower[0], upper_ring[0]) if len(upper_ring) == 1
                    else (lower[1], lower[0], upper_ring[0], upper_ring[1])
                )
                if facing < 0:
                    corners = tuple(reversed(corners))
                face = bm.faces.new([corner[0] for corner in corners])
                face.smooth = True
                for loop, corner in zip(face.loops, corners):
                    loop[self.colour] = (*[min(1.0, c) for c in corner[1]], 1.0)
                faces.append(face)
        return faces, end

    # --------------------------------------------------------------- solids
    def box(self, low, high, radius, colour, segments=2, sharp_sides=(), matrix=None):
        """A box with every edge rounded, except those of `sharp_sides`
        ("+x", "-z" and so on), which stay flat-cut.

        The same shape as party_style.add_box, with its edges handed to the
        bevel in a fixed order, so a rebuild gives the same vertex order.
        """
        bm = self.bm
        low, high = Vector(low), Vector(high)
        verts = bmesh.ops.create_cube(bm, size=1.0)["verts"]
        bmesh.ops.scale(bm, vec=high - low, verts=verts)
        bmesh.ops.translate(bm, vec=(low + high) / 2, verts=verts)
        faces = unique(face for vert in verts for face in vert.link_faces)
        if radius > 0:
            axes = {"x": 0, "y": 1, "z": 2}
            for face in faces:
                face.normal_update()
            sharp = [
                face for side in sharp_sides for face in faces
                if face.normal[axes[side[1]]] * (1 if side[0] == "+" else -1) > 0.9
            ]
            edges = unique(
                edge for face in faces for edge in face.edges
                if not any(linked in sharp for linked in edge.link_faces)
            )
            before = set(bm.faces)
            bmesh.ops.bevel(
                bm, geom=edges, offset=radius, offset_type="OFFSET", segments=segments,
                profile=0.5, affect="EDGES", clamp_overlap=True,
            )
            faces = [face for face in faces if face.is_valid] + [face for face in bm.faces if face not in before]
        if matrix is not None:
            bmesh.ops.transform(bm, matrix=matrix, verts=unique(v for f in faces for v in f.verts))
        return self.paint(faces, colour)

    def rings(self, rings, colours=None, cap_start=False, cap_end=False, closed=False):
        """Skins a list of vertex rings (lists of positions) into quads.

        A ring of one point is a pole. `colours` gives one colour per band.
        Returns the faces, band by band, and the created vertex rings.
        """
        bm = self.bm
        made = [[bm.verts.new(point) for point in ring] for ring in rings]
        bands = []
        count = len(made)
        for index in range(count if closed else count - 1):
            a, b = made[index], made[(index + 1) % count]
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                n = len(b)
                band = [bm.faces.new((a[0], b[(i + 1) % n], b[i])) for i in range(n)]
            elif len(b) == 1:
                n = len(a)
                band = [bm.faces.new((a[i], a[(i + 1) % n], b[0])) for i in range(n)]
            else:
                n = len(a)
                band = [
                    bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
                    for i in range(n)
                ]
            bands.append(band)
        caps = []
        if cap_start and len(made[0]) > 2:
            caps.append(bm.faces.new(list(reversed(made[0]))))
        if cap_end and len(made[-1]) > 2:
            caps.append(bm.faces.new(made[-1]))
        faces = [face for band in bands for face in band] + caps
        bmesh.ops.recalc_face_normals(bm, faces=faces)
        for face in faces:
            face.smooth = True
        if colours is not None:
            if isinstance(colours, (str, Vector)):
                colours = [colours] * len(bands)
            for band, colour in zip(bands, colours):
                self.paint(band, colour)
            for cap in caps:
                self.paint([cap], colours[0] if cap is caps[0] and cap_start else colours[-1])
        return bands, caps, made

    def lathe(self, centre, profile, colours, segments=16, axis=UP, squash=(1.0, 1.0)):
        """Revolves (radius, height) points about `axis` through `centre`.

        `colours` is one colour, or a function of (radius, height) at the
        middle of each band.
        """
        centre = Vector(centre)
        frame = Vector(axis).normalized().to_track_quat("Z", "Y").to_matrix()
        rings = []
        for radius, height in profile:
            if radius < 1e-6:
                rings.append([centre + frame @ Vector((0, 0, height))])
            else:
                rings.append([
                    centre + frame @ Vector((
                        radius * squash[0] * math.cos(math.tau * i / segments),
                        radius * squash[1] * math.sin(math.tau * i / segments),
                        height,
                    ))
                    for i in range(segments)
                ])
        bands, _caps, made = self.rings(rings)
        pairs = [
            (p, q) for p, q in zip(profile, profile[1:])
            if not (p[0] < 1e-6 and q[0] < 1e-6)
        ]
        for band, (p, q) in zip(bands, pairs):
            middle = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            self.paint(band, colours(*middle) if callable(colours) else colours)
        return [face for band in bands for face in band], made

    def tube(self, points, radius, colour, segments=8, caps="round", flatten=1.0, up=None):
        """A tube through `points`; `radius` may be a list. Ends are rounded.

        `caps` is "round", "flat" or a pair of those for start and end.
        `flatten` squashes the section along its second axis.
        """
        points = [Vector(point) for point in points]
        radii = radius if isinstance(radius, (list, tuple)) else [radius] * len(points)
        start_cap, end_cap = (caps, caps) if isinstance(caps, str) else caps
        tangents = []
        for index in range(len(points)):
            a = points[max(0, index - 1)]
            b = points[min(len(points) - 1, index + 1)]
            tangents.append((b - a).normalized())
        reference = Vector(up) if up is not None else (UP if abs(tangents[0].z) < 0.9 else Vector((1, 0, 0)))
        normal = tangents[0].cross(reference).normalized()
        frames = []
        for tangent in tangents:
            normal = (normal - tangent * normal.dot(tangent)).normalized()
            frames.append((tangent, normal, tangent.cross(normal).normalized()))

        def ring(point, rad, frame):
            _tangent, normal, binormal = frame
            return [
                point
                + rad * math.cos(math.tau * i / segments) * normal
                + rad * flatten * math.sin(math.tau * i / segments) * binormal
                for i in range(segments)
            ]

        rings = [ring(p, r, f) for p, r, f in zip(points, radii, frames)]
        if start_cap == "round":
            tangent = frames[0][0]
            rings = [
                [points[0] - tangent * radii[0] * 0.85],
                ring(points[0] - tangent * radii[0] * 0.55, radii[0] * 0.72, frames[0]),
            ] + rings
        if end_cap == "round":
            tangent = frames[-1][0]
            rings += [
                ring(points[-1] + tangent * radii[-1] * 0.55, radii[-1] * 0.72, frames[-1]),
                [points[-1] + tangent * radii[-1] * 0.85],
            ]
        bands, caps_made, _made = self.rings(
            rings, cap_start=start_cap == "flat", cap_end=end_cap == "flat",
        )
        faces = [face for band in bands for face in band] + caps_made
        return self.paint(faces, colour)

    def blob(self, centre, radii, colour, segments=12, rings=7, floor=None, matrix=None, shape=None):
        """A smooth ellipsoid with its poles on Z; `shape(direction)` scales
        it per direction.

        Built ring by ring: Blender's own sphere operator does not return
        its faces in the same order on every run.
        """
        centre = Vector(centre)

        def place(direction):
            scale = shape(direction) if shape else 1.0
            position = Vector((
                direction.x * radii[0] * scale,
                direction.y * radii[1] * scale,
                direction.z * radii[2] * scale,
            ))
            if matrix is not None:
                position = matrix @ position
            position += centre
            if floor is not None and position.z < floor:
                position.z = floor
            return position

        loops = [[place(Vector((0.0, 0.0, -1.0)))]]
        for ring in range(1, rings):
            polar = math.pi * ring / rings
            loops.append([
                place(Vector((
                    math.sin(polar) * math.cos(math.tau * index / segments),
                    math.sin(polar) * math.sin(math.tau * index / segments),
                    -math.cos(polar),
                )))
                for index in range(segments)
            ])
        loops.append([place(Vector((0.0, 0.0, 1.0)))])
        bands, _caps, _made = self.rings(loops)
        faces = [face for band in bands for face in band]
        # Fronts face out from the centre, whatever `matrix` did to them.
        for face in faces:
            face.normal_update()
            if face.normal.dot(face.calc_center_median() - centre) < 0:
                face.normal_flip()
        return self.paint(faces, colour)

    # ---------------------------------------------------------------- output
    def top(self, faces):
        return max(vert.co.z for face in faces for vert in face.verts)

    def remove(self, faces):
        verts = unique(vert for face in faces for vert in face.verts)
        for vert in verts:
            self.normals.pop(vert, None)
        bmesh.ops.delete(self.bm, geom=verts, context="VERTS")

    def bounds(self):
        low = Vector([min(vert.co[i] for vert in self.bm.verts) for i in range(3)])
        high = Vector([max(vert.co[i] for vert in self.bm.verts) for i in range(3)])
        return low, high

    def settle(self):
        """Nothing reaches below the ground."""
        for vert in self.bm.verts:
            if vert.co.z < 0:
                vert.co.z = 0.0

    def rest(self):
        """Lowers the model until its lowest point touches the ground."""
        low = min(vert.co.z for vert in self.bm.verts)
        for vert in self.bm.verts:
            vert.co.z -= low

    def commit(self, obj):
        """Writes the mesh into `obj` with authored and weighted normals."""
        bm = self.bm
        bm.normal_update()
        bm.verts.index_update()
        normals = []
        for vert in bm.verts:
            authored = self.normals.get(vert)
            if authored is not None:
                normals.append(authored)
                continue
            faces = vert.link_faces
            if not faces:
                normals.append(UP)
                continue
            largest = max(face.calc_area() for face in faces) or 1.0
            total = Vector((0.0, 0.0, 0.0))
            for loop in vert.link_loops:
                weight = (loop.face.calc_area() / largest) ** 4 * loop.calc_angle()
                total += loop.face.normal * weight
            normals.append(total.normalized() if total.length > 1e-9 else vert.normal)
        low, high = self.bounds()
        triangles = sum(len(face.verts) - 2 for face in bm.faces)
        bm.to_mesh(obj.data)
        bm.free()
        for modifier in list(obj.modifiers):
            obj.modifiers.remove(modifier)
        mesh = obj.data
        for layer in list(mesh.uv_layers):
            mesh.uv_layers.remove(layer)
        for polygon in mesh.polygons:
            polygon.use_smooth = True
        mesh.normals_split_custom_set_from_vertices([tuple(normal) for normal in normals])
        attributes = mesh.color_attributes
        for attribute in [a for a in attributes if a.name != "Color"]:
            attributes.remove(attribute)
        attributes.active_color_name = "Color"
        attributes.render_color_index = attributes.find("Color")
        obj.vertex_groups.clear()
        while len(obj.material_slots) > 1:
            obj.data.materials.pop(index=len(obj.material_slots) - 1)
        mesh.update()
        size = high - low
        print(
            f"  {obj.name}: {triangles} triangles, "
            f"{size.x:.3f} x {size.y:.3f} x {high.z:.3f} high, "
            f"x {low.x:.3f}..{high.x:.3f} y {low.y:.3f}..{high.y:.3f} z from {low.z:.4f}"
        )
        return triangles


def surface(material, roughness):
    """Roughness by band and no metal. The material keeps its link from the
    `Color` attribute to the base colour, which is what exports COLOR_0."""
    party_style.set_surface(material, roughness)
    material.roughness = roughness
    material.metallic = 0.0
    material.use_backface_culling = False


# =============================================================== leaf heaps
LEAF_ROLES = ["autumn_gold", "autumn_amber", "autumn_orange", "autumn_red"]
# A heap is mostly gold, amber and orange, with red as the accent.
HEAP_MIX = [0, 0, 0, 1, 1, 2, 2, 3]
# Body of a heap, under the leaves: the leaf pile role in shade, so a gap
# between leaves reads as depth and never as ground.
HEAP_BODY = tone("leaf_pile", 0.62)


def heap_normal(height_at, x, y, step=0.01):
    dx = (height_at(x + step, y) - height_at(x - step, y)) / (2 * step)
    dy = (height_at(x, y + step) - height_at(x, y - step)) / (2 * step)
    return Vector((-dx, -dy, 1.0)).normalized()


def heap_leaves(
    model, height_at, spots, rng, length=(0.2, 0.27), colours=None, lift=(0.0, 0.05),
    ceiling=None, fits=None, turn=1.3,
):
    """Lays one folded leaf at each spot of a heap, lying on its surface.

    `spots` are (x, y) points, or (x, y, colour index). Each leaf runs from
    its spot down the slope, turned to either side, to the heap's surface a
    leaf length on, where its tip stands `lift` off the heap: the leaves
    lie on the heap like loose shingles, each a little higher or lower than
    its neighbours so they overlap as whole shapes, and only the tips make
    the outline ragged. On the flat top they point any way. A leaf that
    would stand over `ceiling` lies lower, and one that `fits` rejects (it
    leaves the footprint) turns along the edge.
    """
    colours = colours or LEAF_ROLES
    for spot in spots:
        x, y = spot[0], spot[1]
        normal = heap_normal(height_at, x, y)
        slope = Vector((normal.x, normal.y, 0.0))
        # On the flat top a leaf points any way: leaves that all point away
        # from the summit read as a flower.
        steep = min(1.0, slope.length / 0.55)
        reach = mix(math.pi, turn, steep)
        heading = (
            math.atan2(slope.y, slope.x) if slope.length > 1e-4 else 0.0
        ) + rng.uniform(-reach, reach)
        tip_lift = rng.uniform(*lift)
        size = rng.uniform(*length)
        roll = rng.uniform(-0.18, 0.18)
        role = colours[spot[2] if len(spot) > 2 else rng.choice(HEAP_MIX)]
        half_width = rng.uniform(0.33, 0.39)
        fold = rng.uniform(0.45, 0.8)
        arch = rng.uniform(0.03, 0.07)
        value = rng.uniform(0.9, 1.06)
        root = Vector((x, y, height_at(x, y))) + normal * rng.uniform(-0.012, 0.012)
        step = math.copysign(0.3, rng.uniform(-1, 1))
        while True:
            ahead = Vector((math.cos(heading), math.sin(heading)))
            # Shorten the run until its chord is one leaf long.
            run = size
            for _ in range(4):
                end = Vector((x + ahead.x * run, y + ahead.y * run))
                tip = Vector((end.x, end.y, max(height_at(end.x, end.y), 0.004) + tip_lift))
                run *= size / max((tip - root).length, 1e-6)
            along = (tip - root).normalized()
            middle = (root + tip) / 2
            out = heap_normal(height_at, middle.x, middle.y)
            out = Matrix.Rotation(roll, 3, along) @ out
            faces = model.leaf(
                root, along, out, size, role, half_width=half_width, fold=fold,
                arch=arch, value=value, shade_out=(out + UP * 0.5).normalized(),
            )
            inside = fits is None or all(
                fits(vert.co) for face in faces for vert in face.verts
            )
            if inside and (ceiling is None or model.top(faces) <= ceiling):
                break
            model.remove(faces)
            if not inside:
                heading += step
                size *= 0.97
            else:
                root.z -= 0.01
                tip_lift = max(0.0, tip_lift - 0.01)
                fold *= 0.85


def ground_leaf(model, x, y, yaw, rng, role, length=None, z=0.012, fits=None):
    """A loose leaf lying on the ground, its tip a little raised."""
    rise = rng.uniform(0.06, 0.2)
    roll = rng.uniform(-0.25, 0.25)
    size = length or rng.uniform(0.19, 0.25)
    half_width = rng.uniform(0.33, 0.39)
    fold = rng.uniform(0.7, 1.1)
    arch = rng.uniform(0.0, 0.05)
    value = rng.uniform(0.92, 1.05)
    step = rng.choice((-0.3, 0.3))
    while True:
        along = Vector((math.cos(yaw), math.sin(yaw), rise)).normalized()
        out = Matrix.Rotation(roll, 3, along) @ UP
        faces = model.leaf(
            (x, y, z), along, out, size, role, half_width=half_width, fold=fold,
            arch=arch, value=value, shade_out=UP,
        )
        if fits is None or all(fits(vert.co) for face in faces for vert in face.verts):
            return faces
        model.remove(faces)
        yaw += step
        size *= 0.97


# ---------------------------------------------------------------- the mound
MOUND_RADIUS = 0.33
MOUND_HEIGHT = 0.225  # Heap surface; lifted leaf tips stay under MOUND_TOP.
MOUND_TOP = 0.3
MOUND_REACH = 0.435  # No leaf reaches further from the middle.
MOUND_RINGS = [
    # (fraction of the radius, leaves, turn of the first leaf)
    (0.92, 17, 0.0),
    (0.76, 16, 0.2),
    (0.6, 14, 0.5),
    (0.44, 11, 0.1),
    (0.28, 8, 0.6),
    (0.12, 5, 0.7),
]
MOUND_LOOSE = 16
MOUND_SKIRT = 16  # Leaves lying on the ground round the foot.
MOUND_STRAYS = [(-0.27, 0.22, 2.5), (0.29, -0.1, -0.4), (0.06, 0.3, 1.4)]


def mound_height(x, y, scale=1.0):
    """A heaped pile: a full round top and sides that flare out to the ground."""
    angle = math.atan2(y, x)
    wobble = 1 + 0.07 * math.sin(3 * angle + 0.6) + 0.045 * math.sin(5 * angle + 2.1)
    r = math.hypot(x, y) / (MOUND_RADIUS * scale * wobble)
    if r >= 1:
        return 0.0
    return MOUND_HEIGHT * scale * (1 - r * r) ** 0.85 * (1 + 0.1 * math.sin(2.4 * x / scale + 1.0) * math.cos(2.9 * y / scale))


def build_leaf_mound(model, scale=1.0, seed=11, leaf_scale=1.0, strays=True, top=MOUND_TOP):
    rng = Random(seed)

    def height_at(x, y):
        return mound_height(x, y, scale)

    # The closed inner mass, a little under the leaf surface.
    segments = 14
    rings = [[Vector((0.0, 0.0, height_at(0, 0) * 0.86))]]
    for fraction in (0.3, 0.58, 0.8, 0.92):
        ring = []
        for index in range(segments):
            angle = math.tau * index / segments
            wobble = 1 + 0.07 * math.sin(3 * angle + 0.6) + 0.045 * math.sin(5 * angle + 2.1)
            radius = MOUND_RADIUS * scale * wobble * fraction * 0.95
            x, y = radius * math.cos(angle), radius * math.sin(angle)
            ring.append(Vector((x, y, height_at(x, y) * 0.86 if fraction < 1 else 0.0)))
        rings.append(ring)
    model.rings(rings, colours=HEAP_BODY)
    def fits(point):
        return math.hypot(point.x, point.y) <= MOUND_REACH * scale

    spots = []
    for fraction, count, turn in MOUND_RINGS:
        for index in range(count):
            angle = math.tau * (index + turn + rng.uniform(-0.22, 0.22)) / count
            radius = MOUND_RADIUS * scale * (fraction + rng.uniform(-0.05, 0.05))
            spots.append((radius * math.cos(angle), radius * math.sin(angle)))
    length = (0.2 * leaf_scale, 0.27 * leaf_scale)
    heap_leaves(model, height_at, spots, rng, length=length, ceiling=top - 0.004, fits=fits)
    # Loose leaves on top of the layer, tips up: the ragged outline.
    loose = []
    for index in range(MOUND_LOOSE):
        angle = math.tau * (index + rng.uniform(-0.3, 0.3)) / MOUND_LOOSE
        radius = MOUND_RADIUS * scale * rng.uniform(0.25, 0.8)
        loose.append((radius * math.cos(angle), radius * math.sin(angle)))
    heap_leaves(
        model, height_at, loose, rng, length=length, lift=(0.05, 0.11),
        ceiling=top - 0.004, fits=fits, turn=2.2,
    )
    # A skirt of leaves on the ground, in and out of the foot of the heap.
    for index in range(MOUND_SKIRT):
        angle = math.tau * (index + rng.uniform(-0.3, 0.3)) / MOUND_SKIRT
        radius = MOUND_RADIUS * scale * rng.uniform(0.7, 0.92)
        yaw = angle + rng.uniform(-0.9, 0.9)
        ground_leaf(
            model, radius * math.cos(angle), radius * math.sin(angle), yaw, rng,
            LEAF_ROLES[rng.choice(HEAP_MIX)], length=rng.uniform(*length) * 0.95, fits=fits,
        )
    if strays:
        for index, (x, y, yaw) in enumerate(MOUND_STRAYS):
            ground_leaf(
                model, x * scale, y * scale, yaw, rng, LEAF_ROLES[(index * 2 + 1) % 4],
                fits=fits,
            )
    model.settle()
    highest = model.bounds()[1].z
    if highest > top:
        raise RuntimeError(f"leaf mound is {highest:.3f} high, over {top}")


RAKE_PILE_SCALE = 0.8
RAKE_PILE_TOP = 0.25
# The heap lies behind the rake's head, so the tines rest on its near slope
# instead of under it.
RAKE_PILE_CENTRE = (0.0, -0.09, 0.0)


def build_leaf_rake_pile(model):
    """The leaf rake's heap: the mound at 80%, with leaves of nearly its size."""
    build_leaf_mound(
        model, scale=RAKE_PILE_SCALE, seed=5, leaf_scale=0.92, strays=False,
        top=RAKE_PILE_TOP,
    )
    bmesh.ops.translate(model.bm, vec=RAKE_PILE_CENTRE, verts=list(model.bm.verts))


def build_autumn_leaf_pile_mound(obj, material):
    surface(material, SATIN)
    model = Model()
    build_leaf_mound(model)
    return model.commit(obj)


# -------------------------------------------------------------- the crescent
# A swept pile: a thick belly at +X that thins into two horns, open toward
# -X, where the default camera looks into its curve.
CRESCENT_CENTRE = Vector((-0.14, 0.0))
CRESCENT_RADIUS = 0.39
CRESCENT_SPAN = 1.15  # Radians from the belly to the end of each horn.
CRESCENT_HALF_WIDTH = (0.155, 0.075)  # Belly, horn.
CRESCENT_HEIGHT = (0.185, 0.1)  # Heap surface at the belly and the horn.
CRESCENT_TOP = 0.24
CRESCENT_REACH = 0.44  # Half the footprint, in X and in Y.
CRESCENT_STATIONS = 13
CRESCENT_ROWS = (-0.78, -0.4, 0.0, 0.4, 0.78)


def crescent_section(angle):
    """Half width and height of the heap at `angle` along the arc."""
    t = min(1.0, abs(angle) / CRESCENT_SPAN)
    half = mix(CRESCENT_HALF_WIDTH[0], CRESCENT_HALF_WIDTH[1], t ** 1.6)
    height = mix(CRESCENT_HEIGHT[0], CRESCENT_HEIGHT[1], t ** 1.8)
    return half, height * (1 + 0.07 * math.sin(5.2 * angle + 0.8))


def crescent_point(angle, across):
    """A point `across` (in units) from the arc's centre line, outward +."""
    radius = CRESCENT_RADIUS + across
    return Vector((
        CRESCENT_CENTRE.x + radius * math.cos(angle),
        CRESCENT_CENTRE.y + radius * math.sin(angle),
    ))


def crescent_height(x, y):
    offset = Vector((x, y)) - CRESCENT_CENTRE
    angle = math.atan2(offset.y, offset.x)
    if abs(angle) <= CRESCENT_SPAN:
        half, height = crescent_section(angle)
        r = abs(offset.length - CRESCENT_RADIUS) / half
    else:
        # A round end to each horn.
        end = math.copysign(CRESCENT_SPAN, angle)
        half, height = crescent_section(end)
        r = (Vector((x, y)) - crescent_point(end, 0.0)).length / half
    return height * (1 - r * r) ** 0.85 if r < 1 else 0.0


def build_autumn_leaf_pile_crescent(obj, material):
    surface(material, SATIN)
    model = Model()
    rng = Random(23)

    def fits(point):
        return abs(point.x) <= CRESCENT_REACH and abs(point.y) <= CRESCENT_REACH

    # The closed inner mass: sections across the arc, a point at each end.
    sections = 12
    rings = []
    for index in range(sections + 1):
        angle = mix(-CRESCENT_SPAN, CRESCENT_SPAN, index / sections)
        half, _height = crescent_section(angle)
        ring = []
        for across in (-0.9, -0.55, 0.0, 0.55, 0.9):
            point = crescent_point(angle, across * half)
            z = crescent_height(point.x, point.y) * 0.86 if abs(across) < 0.9 else 0.0
            ring.append(Vector((point.x, point.y, z)))
        rings.append(ring)
    for end, at in ((-CRESCENT_SPAN, 0), (CRESCENT_SPAN, len(rings))):
        half, _height = crescent_section(end)
        tangent = Vector((-math.sin(end), math.cos(end))) * math.copysign(1.0, end)
        tip = crescent_point(end, 0.0) + tangent * half * 0.8
        rings.insert(at, [Vector((tip.x, tip.y, 0.0))])
    model.rings(rings, colours=HEAP_BODY)

    spots = []
    for station in range(CRESCENT_STATIONS):
        angle = mix(-CRESCENT_SPAN, CRESCENT_SPAN, (station + 0.5) / CRESCENT_STATIONS)
        half, _height = crescent_section(angle)
        for row in CRESCENT_ROWS:
            if half < 0.1 and abs(row) == 0.4:
                continue  # The horns are three leaves wide.
            point = crescent_point(
                angle + rng.uniform(-0.035, 0.035), (row + rng.uniform(-0.1, 0.1)) * half,
            )
            spots.append((point.x, point.y))
    length = (0.19, 0.25)
    heap_leaves(model, crescent_height, spots, rng, length=length, ceiling=CRESCENT_TOP - 0.004, fits=fits)
    loose = []
    for index in range(12):
        angle = mix(-CRESCENT_SPAN, CRESCENT_SPAN, (index + rng.uniform(0.2, 0.8)) / 12)
        half, _height = crescent_section(angle)
        point = crescent_point(angle, rng.uniform(-0.5, 0.5) * half)
        loose.append((point.x, point.y))
    heap_leaves(
        model, crescent_height, loose, rng, length=length, lift=(0.04, 0.09),
        ceiling=CRESCENT_TOP - 0.004, fits=fits, turn=2.2,
    )
    # A skirt on the ground along both edges and round the horns.
    for index in range(26):
        t = (index + rng.uniform(0.15, 0.85)) / 26
        side = 1 if index % 2 else -1
        angle = mix(-CRESCENT_SPAN * 1.08, CRESCENT_SPAN * 1.08, t)
        half, _height = crescent_section(angle)
        point = crescent_point(angle, side * half * rng.uniform(0.72, 0.95))
        yaw = angle + (0.0 if side > 0 else math.pi) + rng.uniform(-0.9, 0.9)
        ground_leaf(
            model, point.x, point.y, yaw, rng, LEAF_ROLES[rng.choice(HEAP_MIX)],
            length=rng.uniform(*length) * 0.95, fits=fits,
        )
    model.settle()
    highest = model.bounds()[1].z
    if highest > CRESCENT_TOP:
        raise RuntimeError(f"leaf crescent is {highest:.3f} high, over {CRESCENT_TOP}")
    return model.commit(obj)


# ========================================================= ornamental grasses
# One fountain of golden grass per model. The blades root round the three
# wind roots of packages/js/src/autumnGrasses (`autumnGrassWind.roots`, here
# in Blender axes), at ground level: there is no base.
GRASS_ROOTS = [(-0.1, -0.09), (0.12, -0.025), (-0.01, 0.13)]
GRASS_REACH = 0.4  # Foliage stays inside 0.82 x 0.82, less the wind's 0.04.
# The wind moves a tip 0.04 at most and the hitbox ends at 0.45.
GRASS_FIT = 0.408
# (root colour, tip colour): mostly hay, some paler straw, a few deeper.
def _yellow(colour):
    """Dry grass under the warm sun drifts to peach; hold it at straw gold."""
    return Vector((colour.x * 0.97, colour.y * 1.06, colour.z * 0.82))


GRASS_GOLD = _yellow(mix(albedo("hay"), albedo("autumn_gold"), 0.3))
GRASS_HAY = _yellow(albedo("hay"))
GRASS_PALE = _yellow(mix(albedo("hay"), albedo("cream"), 0.45))
GRASS_TONES = [
    (GRASS_GOLD * 1.0, GRASS_HAY * 1.22),
    (GRASS_GOLD * 1.0, GRASS_HAY * 1.22),
    (GRASS_HAY * 1.05, GRASS_PALE * 1.2),
    (_yellow(albedo("hay_shade")) * 1.0, GRASS_HAY * 1.15),
]
# Rings of blades from the middle out: (count, apex low/high, reach low/high,
# tip height as a share of the apex low/high, width, steps).
TUFT_RINGS = [
    (13, (0.28, 0.335), (0.02, 0.08), (1.0, 1.0), 0.042, 4),
    (17, (0.25, 0.31), (0.12, 0.2), (0.75, 0.95), 0.042, 4),
    (21, (0.2, 0.27), (0.22, 0.3), (0.4, 0.7), 0.04, 5),
    (19, (0.13, 0.2), (0.28, 0.36), (0.2, 0.45), 0.038, 5),
    # Short blades round the foot, over the heart of the clump.
    (11, (0.1, 0.16), (0.06, 0.13), (1.0, 1.0), 0.045, 3),
]


def grass_core(model, radius, height):
    """The dense heart of a clump, so no ground shows between the blades."""
    profile = [(0.0, height), (radius * 0.45, height * 0.86), (radius * 0.85, height * 0.45), (radius, 0.0)]
    root, top = _yellow(albedo("hay_shade")) * 0.9, GRASS_HAY * 1.05
    faces, _ = model.lathe((0, 0, 0), profile, root, segments=9)
    model.paint_verts(faces, lambda co: mix(root, top, smooth(co.z / height)))
    return faces


def grass_clump(model, rng, rings, scale=1.0, height=1.0, reach_limit=GRASS_REACH):
    """A fountain of blades: upright in the middle, arching low at the rim."""
    for ring, (count, apex, reach, hang, width, steps) in enumerate(rings):
        for index in range(count):
            azimuth = math.tau * (index + rng.uniform(-0.32, 0.32)) / count + ring * 0.37
            # Each blade roots near the wind root on its side of the clump.
            nearest = max(
                GRASS_ROOTS,
                key=lambda r: r[0] * math.cos(azimuth) + r[1] * math.sin(azimuth),
            )
            spread = rng.uniform(0.25, 0.75) * (0.55 + 0.15 * ring)
            jitter = rng.uniform(0.0, 0.035)
            root = Vector((
                nearest[0] * spread + jitter * math.cos(azimuth + 1.7),
                nearest[1] * spread + jitter * math.sin(azimuth + 1.7),
                0.0,
            ))
            top = rng.uniform(*apex) * height
            out = rng.uniform(*reach) * scale
            # Keep the tip inside the footprint.
            far = root.xy + Vector((math.cos(azimuth), math.sin(azimuth))) * out
            if far.length > reach_limit:
                out *= reach_limit / far.length
            root_colour, tip_colour = GRASS_TONES[rng.randrange(len(GRASS_TONES))]
            model.blade(
                root, azimuth, top, out, width * rng.uniform(0.85, 1.15), root_colour,
                tip_colour=tip_colour, tip_height=top * rng.uniform(*hang), steps=steps,
                twist=rng.uniform(-0.5, 0.5), value=rng.uniform(0.95, 1.06), root_value=0.72,
                lean=rng.uniform(0.25, 0.45),
            )


def build_autumn_grass_tuft(obj, material):
    surface(material, MATTE)
    model = Model()
    grass_core(model, 0.1, 0.085)
    grass_clump(model, Random(7), TUFT_RINGS)
    model.settle()
    fit_check(model, "AutumnGrassTuft", GRASS_FIT, 0.345)
    return model.commit(obj)


# Lower, tighter clump under the seed heads, so the stems stand clear of it.
SEED_CLUMP_RINGS = [
    (9, (0.2, 0.25), (0.02, 0.07), (1.0, 1.0), 0.042, 4),
    (13, (0.19, 0.24), (0.1, 0.17), (0.75, 0.95), 0.042, 4),
    (17, (0.15, 0.21), (0.2, 0.27), (0.4, 0.7), 0.04, 5),
    (15, (0.1, 0.16), (0.26, 0.33), (0.2, 0.45), 0.038, 5),
    (9, (0.08, 0.13), (0.06, 0.12), (1.0, 1.0), 0.045, 3),
]
# Seed stems: (root index, azimuth, top of the stem, lean out, head length).
SEED_STEMS = [
    (0, 3.55, 0.48, 0.13, 0.21),
    (0, 4.5, 0.38, 0.15, 0.19),
    (1, 5.75, 0.44, 0.12, 0.2),
    (1, 0.35, 0.35, 0.13, 0.19),
    (2, 1.35, 0.5, 0.11, 0.21),
    (2, 2.4, 0.39, 0.14, 0.19),
    (1, 5.0, 0.29, 0.1, 0.18),
    (0, 2.9, 0.3, 0.15, 0.18),
]
SEED_STEM = _yellow(albedo("hay_shade")) * 0.95
SEED_HEAD_ROOT = _yellow(albedo("nut_caramel")) * 0.95
SEED_HEAD_TIP = GRASS_PALE * 1.2
SEED_TOP = 0.69


def seed_head(model, root, azimuth, top, lean, length):
    """A tall stem that arches out and ends in a plump, nodding seed plume."""
    root = Vector(root)
    outward = Vector((math.cos(azimuth), math.sin(azimuth), 0.0))
    middle = root + outward * lean * 0.25 + UP * top * 0.6
    end = root + outward * lean + UP * top

    def stem(t):
        return root * (1 - t) ** 2 + middle * 2 * t * (1 - t) + end * t * t

    model.tube(
        [stem(t) for t in (0.0, 0.35, 0.7, 1.0)], [0.012, 0.011, 0.01, 0.01], SEED_STEM,
        segments=4, caps=("flat", "flat"),
    )
    # The plume carries on along the stem and nods over toward its tip.
    tangent = (stem(1.0) - stem(0.9)).normalized()
    nod = (outward * 0.8 - UP * 0.55).normalized()
    points, radii = [], []
    for step, girth in enumerate([0.013, 0.03, 0.034, 0.027, 0.013]):
        t = step / 4
        bend = (tangent * (1 - t * 0.55) + nod * t * 0.55).normalized()
        points.append((points[-1] + bend * length / 4) if points else end - tangent * 0.01)
        radii.append(girth * length / 0.16)
    faces = model.tube(points, radii, SEED_HEAD_TIP, segments=7)
    start, finish = points[0], points[-1]
    span = (finish - start).length

    def shade(co):
        t = max(0.0, min(1.0, (co - start).dot(finish - start) / (span * span)))
        return mix(SEED_HEAD_ROOT, SEED_HEAD_TIP, smooth(t * 1.25))

    model.paint_verts(faces, shade)
    return faces


def build_autumn_seed_heads(obj, material):
    surface(material, MATTE)
    model = Model()
    grass_core(model, 0.1, 0.075)
    grass_clump(model, Random(19), SEED_CLUMP_RINGS, reach_limit=0.37)
    for index, azimuth, top, lean, length in SEED_STEMS:
        anchor = GRASS_ROOTS[index]
        seed_head(model, (anchor[0] * 0.55, anchor[1] * 0.55, 0.0), azimuth, top, lean, length)
    model.settle()
    fit_check(model, "AutumnSeedHeads", GRASS_FIT, SEED_TOP)
    return model.commit(obj)


# ================================================================= woodland
WOODLAND_REACH = 0.43


def lobed_leaf(model, root, yaw, length, colour, lobes, lift=0.012, curl=0.05, value=1.0):
    """A flat leaf with a lobed outline, lying on the ground.

    `lobes` are (along, half width) fractions of `length` down one side;
    the other side mirrors them. One raised point on the midrib carries the
    fold, as on the folded leaf. Returns the faces.
    """
    bm = model.bm
    root = Vector(root)
    along = Vector((math.cos(yaw), math.sin(yaw), 0.0))
    across = Vector((-math.sin(yaw), math.cos(yaw), 0.0))
    base = albedo(colour) if isinstance(colour, str) else Vector(colour)

    def point(t, side, height, light):
        position = root + along * t * length + across * side * length + UP * (lift + height * length)
        vert = bm.verts.new(position)
        model.normals[vert] = (UP + across * side * 0.9 + along * (t - 0.5) * 0.5).normalized()
        level = light * value
        red = 1 - LEAF_ROOT_RED * (1 - t)
        return vert, Vector((base.x * level, base.y * level * red, base.z * level * red))

    rim = [point(0.0, 0.0, 0.0, 0.5)]
    # Counter-clockwise seen from above: down the right side, round the tip,
    # back up the left.
    for t, width in lobes:
        rim.append(point(t, -width, curl * (0.4 + width), 0.5 + 0.62 * t))
    rim.append(point(1.0, 0.0, curl * 0.6, 1.2))
    for t, width in reversed(lobes):
        rim.append(point(t, width, curl * (0.4 + width), 0.42 + 0.56 * t))
    rib = point(0.5, 0.0, curl * 2.2, 1.12)
    faces = []
    for index in range(len(rim)):
        corners = (rib, rim[index], rim[(index + 1) % len(rim)])
        face = bm.faces.new([corner[0] for corner in corners])
        face.smooth = True
        for loop, corner in zip(face.loops, corners):
            loop[model.colour] = (*[min(1.0, c) for c in corner[1]], 1.0)
        faces.append(face)
    return faces


OAK_LOBES = [(0.1, 0.07), (0.22, 0.24), (0.33, 0.12), (0.47, 0.31), (0.58, 0.15), (0.72, 0.27), (0.82, 0.12), (0.92, 0.15)]


def hand_leaf(model, root, yaw, length, colour, leaflets=5, spread=1.05, value=1.0):
    """A horse-chestnut leaf: folded leaflets fanned from one stalk."""
    root = Vector(root)
    faces = []
    for index in range(leaflets):
        share = index / (leaflets - 1) * 2 - 1
        angle = yaw + share * spread
        along = Vector((math.cos(angle), math.sin(angle), 0.06))
        faces += model.leaf(
            root + UP * 0.004 * index, along, UP, length * (1.0 - 0.3 * share * share),
            colour, half_width=0.27, fold=0.5, value=value * (1.0 - 0.06 * abs(share)),
        )
    stalk = Vector((math.cos(yaw + math.pi), math.sin(yaw + math.pi), 0.0))
    faces += model.tube(
        [root + UP * 0.012, root + stalk * length * 0.3 + UP * 0.012], [0.012, 0.01],
        tone("trunk", 0.9), segments=4,
    )
    return faces


ACORN_NUT = [
    (0.0, -0.035), (0.07, -0.02), (0.13, 0.0), (0.42, 0.05), (0.74, 0.15), (0.94, 0.28),
    (1.0, 0.42), (0.97, 0.56), (0.86, 0.66), (0.0, 0.7),
]
ACORN_CAP = [
    (0.84, 0.6), (1.06, 0.565), (1.15, 0.6), (1.17, 0.68), (1.08, 0.79), (0.84, 0.88),
    (0.46, 0.94), (0.0, 0.955),
]
# Acorns: (tip position, axis, length, radius, turn of the stalk).
ACORNS = [
    # Standing on its point, leaning a little, cap up.
    ((-0.13, 0.12, 0.012), (0.22, 0.1, 1.0), 0.285, 0.1, 0.6),
    # Lying on its side, cap toward the camera's left.
    ((0.3, 0.19, 0.105), (-1.0, -0.42, 0.06), 0.27, 0.097, 2.2),
    # Leaning low over the ground on its cap rim.
    ((-0.2, -0.27, 0.07), (0.86, 0.3, 0.42), 0.25, 0.09, 4.0),
]
ACORN_NUT_COLOUR = tone("nut_caramel", 1.0)
ACORN_NUT_LIGHT = mix(albedo("nut_caramel"), albedo("hay"), 0.55) * 1.06
ACORN_CAP_COLOUR = tone("conker", 0.82)
ACORN_CAP_LIGHT = mix(albedo("conker"), albedo("acorn_cap"), 0.6)


def acorn(model, tip, axis, length, radius, turn):
    tip = Vector(tip)
    axis = Vector(axis).normalized()
    nut = [(r * radius, h * length) for r, h in ACORN_NUT]
    faces, _ = model.lathe(tip, nut, ACORN_NUT_COLOUR, segments=14, axis=axis)

    def nut_shade(co):
        t = (co - tip).dot(axis) / length
        # Pale toward the point, deeper under the cap, with a dark nib.
        if t < 0.0:
            return tone("conker", 0.8)
        return mix(ACORN_NUT_LIGHT, ACORN_NUT_COLOUR * 0.92, smooth((t - 0.05) / 0.6))

    model.paint_verts(faces, nut_shade)
    cap = [(r * radius, h * length) for r, h in ACORN_CAP]
    # Rows of scales read as bands of two browns.
    bands = [ACORN_CAP_COLOUR * 0.85, ACORN_CAP_LIGHT, ACORN_CAP_COLOUR, ACORN_CAP_LIGHT, ACORN_CAP_COLOUR, ACORN_CAP_LIGHT * 1.05, ACORN_CAP_COLOUR]
    index = iter(bands)
    faces, _ = model.lathe(tip, cap, lambda _r, _h: next(index), segments=14, axis=axis)
    top = tip + axis * length * 0.94
    side = axis.cross(UP)
    side = side.normalized() if side.length > 0.2 else Vector((1.0, 0.0, 0.0))
    bend = (side * math.cos(turn) + axis.cross(side) * math.sin(turn)).normalized()
    model.tube(
        [top, top + axis * 0.035 + bend * 0.006, top + axis * 0.062 + bend * 0.026],
        [0.021, 0.018, 0.017], tone("trunk", 0.85), segments=6, caps=("flat", "round"),
    )


def fit_check(model, name, reach, top):
    low, high = model.bounds()
    widest = max(-low.x, high.x, -low.y, high.y)
    if widest > reach + 1e-6 or high.z > top + 1e-6:
        raise RuntimeError(f"{name}: reaches {widest:.3f} (limit {reach}), stands {high.z:.3f} (limit {top})")


def build_woodland_acorns(obj, material):
    surface(material, SATIN)
    model = Model()
    lobed_leaf(model, (0.08, -0.03, 0.0), -0.75, 0.4, "autumn_amber", OAK_LOBES, curl=0.07)
    lobed_leaf(model, (0.02, 0.2, 0.0), 2.95, 0.34, "autumn_gold", OAK_LOBES, curl=0.06, value=0.96)
    for spec in ACORNS:
        acorn(model, *spec)
    model.settle()
    model.rest()
    fit_check(model, "WoodlandAcorns", WOODLAND_REACH, 0.345)
    return model.commit(obj)


CONKER_COLOUR = tone("conker", 0.9)
CONKER_DEEP = tone("conker", 0.68)
CONKER_MARK = mix(albedo("cream"), albedo("nut_caramel"), 0.3)
HUSK_GREEN = mix(albedo("crop_leaf_light"), albedo("autumn_gold"), 0.35)
HUSK_SHADE = mix(albedo("crop_leaf"), albedo("autumn_gold"), 0.3) * 0.9
HUSK_INSIDE = mix(albedo("cream"), albedo("hay"), 0.35)
# Conkers: (centre, radius, direction of the pale mark).
CONKERS = [
    ((-0.2, 0.14, 0.098), 0.118, (-0.55, 0.45, 0.7)),
    ((0.1, 0.27, 0.088), 0.105, (0.25, 0.9, 0.4)),
    # This one shows its mark from the far side, where the covers are taken.
    ((-0.02, -0.27, 0.082), 0.098, (0.6, -0.5, 0.62)),
]


def conker(model, centre, radius, mark):
    """A glossy round conker with its pale mark toward `mark`."""
    mark = Vector(mark).normalized()
    matrix = mark.to_track_quat("Z", "Y").to_matrix()
    faces = model.blob(
        centre, (radius, radius * 1.04, radius * 0.86), CONKER_COLOUR, segments=12, rings=8,
        matrix=matrix,
    )
    centre = Vector(centre)
    for face in faces:
        if not face.is_valid:
            continue
        facing = (face.calc_center_median() - centre).normalized().dot(mark)
        colour = CONKER_MARK if facing > 0.8 else mix(CONKER_COLOUR, CONKER_DEEP, smooth((0.3 - facing) / 1.1))
        for loop in face.loops:
            loop[model.colour] = (*colour, 1.0)
    return faces


def husk(model, centre, radius, opening, cut=0.15, spikes=14, seed=3):
    """Half of a spiky green husk: a thick bowl open toward `opening`."""
    centre = Vector(centre)
    opening = Vector(opening).normalized()
    wall = radius * 0.2
    outer, inner = [], []
    steps = 5
    limit = math.pi / 2 + math.asin(cut)
    for step in range(steps + 1):
        angle = limit * step / steps
        outer.append((radius * math.sin(angle), -radius * math.cos(angle)))
        inner.append(((radius - wall) * math.sin(angle), -(radius - wall) * math.cos(angle)))
    lip = outer[-1][1]
    profile = outer + [(radius - wall * 0.5, lip + wall * 0.35)] + list(reversed(inner))
    count = len(outer)
    band = iter(range(len(profile)))

    def colour(_r, _h):
        index = next(band)
        if index < count - 1:
            return mix(HUSK_SHADE, HUSK_GREEN, smooth(index / (count - 2)))
        if index < count + 1:
            return mix(HUSK_GREEN, HUSK_INSIDE, 0.45 if index == count - 1 else 0.85)
        return mix(HUSK_INSIDE, tone("nut_caramel", 0.9), smooth((index - count) / steps) * 0.55)

    faces, _ = model.lathe(centre, profile, colour, segments=12, axis=opening)
    frame = opening.to_track_quat("Z", "Y").to_matrix()
    rng = Random(seed)
    for index in range(spikes):
        # Spread over the outside of the bowl, clear of the lip.
        polar = math.acos(1 - (index + 0.5) / spikes * (1 + cut * 0.5))
        turn = index * 2.399963 + rng.uniform(-0.2, 0.2)
        direction = frame @ Vector((
            math.sin(polar) * math.cos(turn), math.sin(polar) * math.sin(turn), -math.cos(polar),
        ))
        foot = centre + direction * radius * 0.96
        if foot.z < 0.02:
            continue
        model.lathe(
            foot, [(radius * 0.17, 0.0), (radius * 0.09, radius * 0.2), (0.0, radius * 0.42)],
            mix(HUSK_GREEN, albedo("hay"), 0.35), segments=4, axis=direction,
        )
    return faces


def build_woodland_conkers(obj, material):
    surface(material, SATIN)
    model = Model()
    hand_leaf(model, (0.16, -0.02, 0.0), -0.2, 0.25, "autumn_gold")
    hand_leaf(model, (-0.12, -0.05, 0.0), 2.55, 0.23, "autumn_amber", value=0.97)
    for spec in CONKERS:
        conker(model, *spec)
    # One conker still sits in its husk; the other half lies open beside it.
    husk(model, (0.2, 0.02, 0.105), 0.13, (-0.5, 0.45, 0.75))
    conker(model, (0.185, 0.035, 0.125), 0.092, (-0.5, 0.45, 0.75))
    husk(model, (0.27, -0.26, 0.085), 0.115, (-0.55, -0.35, 0.75), cut=0.0, spikes=12, seed=8)
    model.settle()
    fit_check(model, "WoodlandConkers", WOODLAND_REACH, 0.245)
    return model.commit(obj)


# ================================================================= firewood
BARK = albedo("trunk")
BARK_RIDGES = (1.03, 0.8)  # Tone of a ridge and of the groove beside it.
END_PALE = albedo("end_grain")
END_RING = mix(albedo("nut_caramel"), albedo("timber_dark"), 0.35)
SPLIT_FRESH = mix(albedo("timber_light"), albedo("end_grain"), 0.6) * 1.03
SPLIT_HEART = mix(albedo("timber_light"), albedo("nut_caramel"), 0.45)
# End grain, from the bark in: (share of the radius, colour of the band
# that ends there).
END_RINGS = [(0.93, None), (0.68, END_PALE), (0.56, END_RING), (0.26, END_PALE * 0.98)]
END_BEVEL = 0.014


def log_piece(
    model, pith, y, length, radius, arc=None, roll=0.0, yaw=0.0, seed=0, segments=13,
    bark=BARK, stations=5,
):
    """A firewood log along Y: round, or split to the `arc` (from, to) left
    of it, in radians from +X toward +Z about the pith.

    Bark runs along the round of it in soft ridges and grooves, the split
    faces are fresh pale wood with the heart down their middle, and both
    ends show pale end grain with a caramel ring and heart inside a
    bevelled bark rim. `pith` is the (x, z) of the log's centre line.
    """
    bm = model.bm
    rng = Random(seed)
    px, pz = pith
    whole = arc is None
    if whole:
        angles = [roll + math.tau * i / segments for i in range(segments)]
    else:
        angles = [roll + arc[0] + (arc[1] - arc[0]) * i / segments for i in range(segments + 1)]
    ys = [y - length / 2 + length * i / (stations - 1) for i in range(stations)]
    # Ridges stand a little proud of the grooves and wander in tone along the log.
    grid = [[radius * ((0.982 if index % 2 else 1.018) + rng.uniform(-0.01, 0.01)) for index in range(len(angles))] for _ in ys]
    tones = [[BARK_RIDGES[index % 2] + rng.uniform(-0.08, 0.08) for index in range(len(angles))] for _ in ys]
    cos_yaw, sin_yaw = math.cos(yaw), math.sin(yaw)

    def place(u, w, along):
        return Vector((
            px + u * cos_yaw - (along - y) * sin_yaw,
            y + u * sin_yaw + (along - y) * cos_yaw,
            pz + w,
        ))

    def at(station, index, scale=1.0, along=None):
        reach = grid[station][index] * scale
        return place(
            reach * math.cos(angles[index]), reach * math.sin(angles[index]),
            ys[station] if along is None else along,
        )

    made = []

    def face(points, colours):
        verts = [bm.verts.new(point) for point in points]
        new = bm.faces.new(verts)
        new.smooth = True
        for loop, colour in zip(new.loops, colours):
            loop[model.colour] = (*[min(1.0, c) for c in colour], 1.0)
        made.append(new)
        return verts

    count = len(angles)
    spans = count if whole else count - 1
    # Bark: one welded skin, so it shades round.
    skin = [[bm.verts.new(at(station, index)) for index in range(count)] for station in range(stations)]
    for index in range(spans):
        after = (index + 1) % count
        for station in range(stations - 1):
            corners = ((station, index), (station, after), (station + 1, after), (station + 1, index))
            new = bm.faces.new([skin[row][column] for row, column in corners])
            new.smooth = True
            for loop, (row, column) in zip(new.loops, corners):
                loop[model.colour] = (*(bark * tones[row][column]), 1.0)
            made.append(new)
    # Split faces, each with its own corners so the edge to the bark is crisp.
    if not whole:
        for edge in (0, count - 1):
            for station in range(stations - 1):
                shade = rng.uniform(0.96, 1.03)
                face(
                    [at(station, edge), at(station + 1, edge), place(0, 0, ys[station + 1]), place(0, 0, ys[station])],
                    [SPLIT_FRESH * shade, SPLIT_FRESH * shade, SPLIT_HEART * shade, SPLIT_HEART * shade],
                )
    # Ends.
    for station, out in ((0, -1.0), (stations - 1, 1.0)):
        end = ys[station] + out * END_BEVEL
        rings = [[at(station, index) for index in range(count)]]
        rings += [[at(station, index, scale, end) for index in range(count)] for scale, _ in END_RINGS]
        colours = [bark * 0.78] + [colour for _, colour in END_RINGS[1:]]
        for inner, colour in enumerate(colours):
            for index in range(spans):
                after = (index + 1) % count
                face(
                    [rings[inner][index], rings[inner][after], rings[inner + 1][after], rings[inner + 1][index]],
                    [colour] * 4,
                )
        centre = place(0, 0, end)
        for index in range(spans):
            after = (index + 1) % count
            face([rings[-1][index], rings[-1][after], centre], [END_RING * 0.95] * 3)
    # Fronts face out from the middle of the piece.
    middle = sum((vert.co for row in skin for vert in row), Vector()) / (stations * count)
    bark_verts = {vert for row in skin for vert in row}
    loose = unique(v for f in made if f.is_valid for v in f.verts if v not in bark_verts)
    bmesh.ops.remove_doubles(bm, verts=loose, dist=1e-6)
    for new in made:
        if not new.is_valid:
            continue
        new.normal_update()
        if new.calc_area() < 1e-9:
            continue
        if new.normal.dot(new.calc_center_median() - middle) < 0:
            new.normal_flip()
    return [new for new in made if new.is_valid]


FIREWOOD_TOP = 0.445
# (pith x, pith z, y, length, radius, arc in degrees or None, yaw, seed)
FIREWOOD = [
    # Bottom row: a round log, a half lying on its split face, a round log.
    (-0.27, 0.112, 0.01, 0.66, 0.112, None, 0.03, 1),
    (0.0, 0.0, -0.02, 0.7, 0.13, (0, 180), -0.02, 2),
    (0.275, 0.105, 0.015, 0.58, 0.105, None, 0.045, 3),
    # In the valleys: a wedge standing on its edge and a half, bark down.
    (-0.14, 0.06, 0.025, 0.62, 0.17, (36, 105), -0.035, 4),
    (0.092, 0.227, -0.015, 0.66, 0.115, (180, 360), 0.02, 5),
    # On top: a short round log on the half's split face.
    (0.035, 0.318, 0.0, 0.5, 0.09, None, 0.07, 6),
]


def moss_cushion(model, centre, radii, matrix=None, normal=UP, turn=0.0):
    """A soft domed cushion of moss with a scalloped edge."""
    centre = Vector(centre)

    def scallop(direction):
        angle = math.atan2(direction.y, direction.x) + turn
        return 1.0 + 0.13 * math.sin(3 * angle) + 0.07 * math.sin(5 * angle + 1.1)

    faces = model.blob(centre, radii, albedo("moss"), segments=12, rings=5, matrix=matrix, shape=scallop)
    model.paint_verts(faces, lambda co: mix(
        tone("moss", 0.74), tone("moss", 1.06), smooth((co - centre).dot(normal) / (radii[2] * 0.9)),
    ))


def build_stacked_firewood(obj, material):
    surface(material, SATIN)
    model = Model()
    for x, z, y, length, radius, arc, yaw, seed in FIREWOOD:
        log_piece(
            model, (x, z), y, length, radius,
            arc=None if arc is None else (math.radians(arc[0]), math.radians(arc[1])),
            yaw=yaw, seed=seed,
            segments=13 if arc is None else max(5, round(13 * (arc[1] - arc[0]) / 360) + 2),
        )
    # One accent: a moss cushion on the outer log.
    moss_cushion(model, (-0.27, -0.16, 0.208), (0.075, 0.115, 0.042))
    model.settle()
    fit_check(model, "StackedFirewood", 0.44, FIREWOOD_TOP)
    return model.commit(obj)


# ========================================================== hedgehog shelter
def flat(model, points, colour, facing):
    """One flat face with its own corners, fronting toward `facing`."""
    verts = [model.bm.verts.new(point) for point in points]
    face = model.bm.faces.new(verts)
    face.normal_update()
    if face.normal.dot(Vector(facing)) < 0:
        face.normal_flip()
    colours = colour if isinstance(colour, list) else [colour] * len(points)
    for loop in face.loops:
        loop[model.colour] = (*colours[verts.index(loop.vert)], 1.0)
    return face


def arch_frame(angle, a, b):
    """Point, clockwise tangent and outward normal on a half ellipse over X."""
    point = Vector((a * math.cos(angle), 0.0, b * math.sin(angle)))
    tangent = Vector((a * math.sin(angle), 0.0, -b * math.cos(angle))).normalized()
    normal = Vector((b * math.cos(angle), 0.0, a * math.sin(angle))).normalized()
    return point, tangent, normal


def on_arch(angle, a, b, y, lift=0.0):
    point, tangent, normal = arch_frame(angle, a, b)
    return point + normal * lift + Vector((0.0, y, 0.0)), tangent, normal


SHELTER_ARCH = (0.385, 0.405)
SHELTER_BOARD = 0.045
SHELTER_STAVES = 11
SHELTER_DEPTH = 0.36
SHELTER_WALL = 0.3
# The doorway: half width, height of the straight jambs, rise of its arch.
# The hedgehog walks out through x -0.12..0.12 up to 0.25 high
# (hedgehogModel.unit.ts), which the frame clears by 0.04.
SHELTER_DOOR = (0.19, 0.22, 0.14)
SHELTER_FRAME = 0.028
SHELTER_TOP = 0.485
# Inside the shelter: deep timber in shade, so the doorway reads as dark.
SHELTER_INSIDE = albedo("timber_deep") * 0.5
STAVE_TONES = [
    albedo("timber_light"), albedo("timber_dark"),
    mix(albedo("timber_light"), albedo("timber_dark"), 0.5), albedo("timber_light") * 0.93,
]


def shelter_outline(count, a, b):
    return [(a * math.cos(math.pi - math.pi * i / (count - 1)), b * math.sin(math.pi * i / (count - 1))) for i in range(count)]


def door_outline(steps):
    half, jamb, rise = SHELTER_DOOR
    points = [(-half, 0.0), (-half, jamb)]
    points += [
        (half * math.cos(math.pi - math.pi * k / steps), jamb + rise * math.sin(math.pi * k / steps))
        for k in range(1, steps)
    ]
    return points + [(half, jamb), (half, 0.0)]


def build_hedgehog_shelter(obj, material):
    surface(material, SATIN)
    model = Model()
    rng = Random(31)
    a, b = SHELTER_ARCH
    # The arch: separate staves from the ground on one side to the other.
    step = math.pi / SHELTER_STAVES
    for index in range(SHELTER_STAVES):
        middle = step * (index + 0.5)
        start, _, _ = arch_frame(step * index, a, b)
        finish, _, _ = arch_frame(step * (index + 1), a, b)
        point, tangent, normal = arch_frame(middle, a, b)
        width = (finish - start).length - 0.01
        front = SHELTER_DEPTH + rng.uniform(-0.022, 0.012)
        back = -SHELTER_DEPTH + rng.uniform(-0.012, 0.022)
        matrix = Matrix((
            (tangent.x, 0.0, normal.x, point.x),
            (0.0, 1.0, 0.0, 0.0),
            (tangent.z, 0.0, normal.z, point.z),
            (0.0, 0.0, 0.0, 1.0),
        ))
        shade = STAVE_TONES[(index * 3 + 1) % len(STAVE_TONES)] * rng.uniform(0.95, 1.04)
        faces = model.box(
            (-width / 2, back, -SHELTER_BOARD / 2), (width / 2, front, SHELTER_BOARD / 2),
            0.011, shade, segments=1, matrix=matrix,
        )
        # The inside of the arch stays in shade.
        for face in faces:
            if face.is_valid and face.normal.dot(normal) < -0.9:
                model.paint([face], SHELTER_INSIDE)
    # Front wall with the doorway, set back under the roof.
    steps = 10
    door = door_outline(steps)
    outer = shelter_outline(len(door), a - 0.008, b - 0.008)
    wall_front, wall_back = SHELTER_WALL, SHELTER_WALL - 0.04
    wall = albedo("timber_dark") * 0.92
    for index in range(len(door) - 1):
        (ox, oz), (px, pz) = outer[index], outer[index + 1]
        (dx, dz), (ex, ez) = door[index], door[index + 1]
        shade = wall * (0.94 + 0.1 * ((index * 7) % 3) / 2)
        flat(model, [(ox, wall_front, oz), (px, wall_front, pz), (ex, wall_front, ez), (dx, wall_front, dz)], shade, (0, 1, 0))
        flat(model, [(ox, wall_back, oz), (px, wall_back, pz), (ex, wall_back, ez), (dx, wall_back, dz)], SHELTER_INSIDE, (0, -1, 0))
        reveal = Vector((-(dx + ex) / 2, 0.0, 0.25 - (dz + ez) / 2))
        flat(model, [(dx, wall_front, dz), (ex, wall_front, ez), (ex, wall_back, ez), (dx, wall_back, dz)], albedo("timber_deep"), reveal)
    # The door frame, a rounded band proud of the wall.
    frame = albedo("timber_light") * 1.04
    model.tube(
        [(x, wall_front + 0.012, z) for x, z in door], SHELTER_FRAME, frame,
        segments=6, caps="flat", up=(0, 1, 0),
    )
    # Back wall of upright boards, with a batten across it.
    edges = [-(a - 0.008) + 2 * (a - 0.008) * i / 7 for i in range(8)]
    for index, (left, right) in enumerate(zip(edges, edges[1:])):
        def high(x):
            return (b - 0.008) * math.sqrt(max(0.0, 1 - (x / (a - 0.008)) ** 2))

        shade = STAVE_TONES[(index * 2) % len(STAVE_TONES)] * 0.9
        middle = (left + right) / 2
        outline = [(left, 0.0), (right, 0.0), (right, high(right)), (middle, high(middle)), (left, high(left))]
        flat(model, [(x, -SHELTER_WALL, z) for x, z in outline], shade, (0, -1, 0))
        flat(model, [(x, -SHELTER_WALL + 0.04, z) for x, z in outline], SHELTER_INSIDE * 0.85, (0, 1, 0))
    model.box((-0.27, -SHELTER_WALL - 0.028, 0.13), (0.27, -SHELTER_WALL + 0.004, 0.19), 0.012, albedo("timber_light"), segments=1)
    # Hay bedding, spilling out of the door; under 0.04 where the hedgehog walks.
    hay, hay_shade = GRASS_HAY, _yellow(albedo("hay_shade"))
    faces, _ = model.lathe(
        (0.0, 0.1, 0.0), [(0.0, 0.036), (0.14, 0.034), (0.25, 0.022), (0.3, 0.0)], hay,
        segments=12, squash=(0.95, 1.08),
    )
    model.paint_verts(faces, lambda co: mix(hay_shade * 0.85, hay, smooth((co.y - 0.05) / 0.3)))
    for x, y, azimuth, apex, reach in [
        (-0.21, 0.34, 2.2, 0.11, 0.1), (-0.25, 0.3, 2.9, 0.085, 0.11), (-0.17, 0.36, 1.7, 0.07, 0.06),
        (0.22, 0.34, 0.9, 0.1, 0.1), (0.26, 0.31, 0.3, 0.08, 0.1), (0.18, 0.36, 1.35, 0.065, 0.06),
        (-0.3, 0.35, 2.5, 0.06, 0.08), (0.3, 0.36, 0.7, 0.06, 0.07),
    ]:
        model.blade(
            (x, y, 0.0), azimuth, apex, reach, 0.04, hay_shade, tip_colour=hay * 1.12,
            tip_height=apex * 0.6, steps=3, root_value=0.8,
        )
    # Autumn leaves on the roof, lying on the staves.
    lift = SHELTER_BOARD / 2 + 0.008
    for angle, y, turn, length, role in [
        (1.25, 0.2, 0.5, 0.17, 1), (1.85, 0.05, -0.7, 0.18, 0), (0.95, -0.12, 2.6, 0.16, 2),
        (2.25, -0.2, 0.9, 0.16, 3), (1.6, -0.24, -2.4, 0.15, 0), (2.5, 0.16, -0.4, 0.15, 2),
        (0.6, 0.12, 2.0, 0.14, 0),
    ]:
        root, tangent, normal = on_arch(angle, a, b, y, lift)
        along = (Vector((0.0, 1.0, 0.0)) * math.cos(turn) + tangent * math.sin(turn)).normalized()
        model.leaf(root, along + normal * 0.08, normal, length, LEAF_ROLES[role], fold=0.6, shade_out=normal + UP * 0.6)
    # A little moss, low on the roof.
    for angle, y, size in [(2.05, -0.02, 1.0), (0.78, 0.19, 0.8)]:
        root, tangent, normal = on_arch(angle, a, b, y, SHELTER_BOARD / 2)
        matrix = Matrix((
            (tangent.x, 0.0, normal.x), (0.0, 1.0, 0.0), (tangent.z, 0.0, normal.z),
        ))
        moss_cushion(model, root, (0.1 * size, 0.135 * size, 0.036 * size), matrix, normal, turn=angle)
    model.settle()
    fit_check(model, "HedgehogShelter", 0.44, SHELTER_TOP)
    return model.commit(obj)


# =============================================================== bird feeder
def faceted(model, centre, profile, colour, sides=8, turn=0.0):
    """Revolves (apothem, height) points into a prism of flat sides.

    Every face has its own corners, so the sides stay crisp, as an octagon
    cut from boards does. `colour` is one colour or a function of
    (profile edge, side) giving one.
    """
    centre = Vector(centre)
    reach = 1 / math.cos(math.pi / sides)
    middle_r = sum(r for r, _ in profile) / len(profile)
    middle_z = sum(z for _, z in profile) / len(profile)

    def corner(radius, height, side):
        angle = turn + math.tau * (side + 0.5) / sides
        return centre + Vector((radius * reach * math.cos(angle), radius * reach * math.sin(angle), height))

    faces = []
    for side in range(sides):
        angle = turn + math.tau * (side + 1) / sides
        inside = centre + Vector((middle_r * math.cos(angle), middle_r * math.sin(angle), middle_z))
        for edge, ((r0, z0), (r1, z1)) in enumerate(zip(profile, profile[1:])):
            points = [corner(r0, z0, side), corner(r0, z0, side + 1), corner(r1, z1, side + 1), corner(r1, z1, side)]
            if r0 < 1e-6:
                points = points[1:]
            elif r1 < 1e-6:
                points = points[:3]
            middle = sum(points, Vector()) / len(points)
            shade = colour(edge, side) if callable(colour) else colour
            faces.append(flat(model, points, shade, middle - inside))
    return faces


def beam(model, start, end, width, depth, colour, radius=0.014, roll=0.0):
    """A bevelled timber from `start` to `end`."""
    start, end = Vector(start), Vector(end)
    axis = end - start
    turn = axis.to_track_quat("Y", "Z").to_matrix().to_4x4()
    matrix = Matrix.Translation((start + end) / 2) @ turn @ Matrix.Rotation(roll, 4, "Y")
    return model.box(
        (-width / 2, -axis.length / 2, -depth / 2), (width / 2, axis.length / 2, depth / 2),
        radius, colour, segments=1, matrix=matrix,
    )


SEED_TONES = [
    albedo("hay"), albedo("hay"), albedo("nut_caramel"), albedo("cream"),
    albedo("hay_shade"), albedo("timber_deep") * 0.8,
]


def seed_heap(
    model, centre, radius, height, rng, seeds=9, segments=12, squash=(1.0, 1.0),
    tones=("hay_shade", "hay"),
):
    """A heap of grain: a soft mound, deeper at the foot, with loose seeds on it."""
    centre = Vector(centre)
    profile = [(0.0, height), (radius * 0.42, height * 0.9), (radius * 0.76, height * 0.55), (radius, 0.0)]
    foot, crown = (albedo(role) for role in tones)
    faces, _ = model.lathe(centre, profile, crown, segments=segments, squash=squash)
    # Soft speckles, one tone per vertex.
    speckles = {}

    def grain(co):
        key = tuple(round(value, 5) for value in co)
        if key not in speckles:
            speckles[key] = rng.uniform(-0.4, 0.4)
        share = smooth((co.z - centre.z) / height) * 0.6 + 0.3 + speckles[key]
        return mix(foot * 0.86, crown * 1.06, min(1.0, max(0.0, share)))

    model.paint_verts(faces, grain)
    # Loose seeds spiral out from the top, so they cover the heap evenly.
    for index in range(seeds):
        angle = index * 2.4 + rng.uniform(-0.25, 0.25)
        share = 0.9 * math.sqrt((index + 0.5) / seeds)
        x = math.cos(angle) * radius * share * squash[0]
        y = math.sin(angle) * radius * share * squash[1]
        z = height * (1 - share * share) ** 0.9
        size = rng.uniform(0.9, 1.2) * radius * 0.2
        matrix = Matrix.Rotation(rng.uniform(0, math.tau), 3, "Z") @ Matrix.Rotation(rng.uniform(-0.5, 0.5), 3, "X")
        model.blob(
            centre + Vector((x, y, z + size * 0.2)), (size, size * 0.62, size * 0.5),
            SEED_TONES[(index * 5 + 2) % len(SEED_TONES)], segments=5, rings=3, matrix=matrix,
        )


FEEDER_TRAY = 0.69
FEEDER_TOP = 0.845


def build_bird_feeder(obj, material):
    surface(material, SATIN)
    model = Model()
    rng = Random(47)
    dark, light = albedo("timber_dark"), albedo("timber_light")
    deep = mix(albedo("timber_dark"), albedo("timber_deep"), 0.5)
    # Cross feet, thick enough to stand clear of the grass, braced to the post.
    model.box((-0.33, -0.055, 0.0), (0.33, 0.055, 0.085), 0.022, dark * 0.92, segments=1, sharp_sides=("-z",))
    model.box((-0.055, -0.33, 0.0), (0.055, 0.33, 0.09), 0.022, dark * 0.92, segments=1, sharp_sides=("-z",))
    model.box((-0.06, -0.06, 0.04), (0.06, 0.06, FEEDER_TRAY - 0.02), 0.02, dark, segments=1)
    for index in range(4):
        angle = math.pi / 2 * index
        out = Vector((math.cos(angle), math.sin(angle), 0.0))
        beam(model, out * 0.26 + UP * 0.075, out * 0.045 + UP * 0.36, 0.058, 0.055, light * 0.95)
        # Brackets under the tray, between the perches.
        angle += math.pi / 4
        out = Vector((math.cos(angle), math.sin(angle), 0.0))
        beam(model, out * 0.05 + UP * 0.53, out * 0.215 + UP * (FEEDER_TRAY - 0.008), 0.05, 0.05, light * 0.95)
    # Perches: two dowels through under the tray.
    for axis in (Vector((1, 0, 0)), Vector((0, 1, 0))):
        model.tube(
            [axis * -0.41 + UP * (FEEDER_TRAY - 0.03), axis * 0.41 + UP * (FEEDER_TRAY - 0.03)],
            0.024, light * 1.03, segments=7,
        )
    # The tray: an octagon with a thick rim.
    tray = [
        (0.0, FEEDER_TRAY), (0.3, FEEDER_TRAY), (0.33, FEEDER_TRAY + 0.03), (0.33, FEEDER_TRAY + 0.085),
        (0.312, FEEDER_TRAY + 0.103), (0.272, FEEDER_TRAY + 0.103), (0.254, FEEDER_TRAY + 0.085),
        (0.254, FEEDER_TRAY + 0.03), (0.0, FEEDER_TRAY + 0.03),
    ]

    def tray_colour(edge, side):
        if edge == 0:
            return deep
        if edge >= 7:
            return dark * 0.86
        # Rim boards alternate a little, as cut from different planks.
        return light * (1.03 if side % 2 else 0.95)

    faceted(model, (0, 0, 0), tray, tray_colour, sides=8, turn=math.pi / 8)
    seed_heap(model, (0.01, -0.01, FEEDER_TRAY + 0.03), 0.2, 0.08, rng, seeds=20)
    for x, y in [(0.2, 0.08), (-0.19, 0.11), (-0.12, -0.2), (0.16, -0.17), (0.02, 0.22)]:
        size = rng.uniform(0.03, 0.038)
        model.blob(
            (x, y, FEEDER_TRAY + 0.03 + size * 0.4), (size, size * 0.62, size * 0.5),
            SEED_TONES[rng.randrange(len(SEED_TONES))], segments=6, rings=4,
            matrix=Matrix.Rotation(rng.uniform(0, math.tau), 3, "Z"),
        )
    model.settle()
    fit_check(model, "BirdFeeder", 0.44, FEEDER_TOP)
    return model.commit(obj)


# ========================================================= seed drying rack
HEAD_DISC = mix(albedo("nut_caramel"), albedo("conker"), 0.35)
HEAD_BACK = _yellow(albedo("hay_shade"))
HEAD_PETAL = mix(albedo("hay"), albedo("autumn_gold"), 0.5) * 1.12


def flower_head(model, centre, axis, radius, rng, petals=9):
    """A dried sunflower head: a seeded disc with a ring of dry petals,
    facing along `axis`."""
    centre = Vector(centre)
    axis = Vector(axis).normalized()
    profile = [
        (0.0, -radius * 0.34), (radius * 0.55, -radius * 0.3), (radius, -radius * 0.04),
        (radius * 0.98, radius * 0.1), (radius * 0.74, radius * 0.2), (radius * 0.4, radius * 0.3),
        (0.0, radius * 0.34),
    ]
    band = iter(range(len(profile)))

    def colour(_r, _h):
        index = next(band)
        if index < 2:
            return HEAD_BACK * (0.85 + 0.1 * index)
        if index == 2:
            return mix(HEAD_BACK, albedo("hay_shade"), 0.6)
        return HEAD_DISC * (0.9 + 0.12 * (index - 3))

    faces, _ = model.lathe(centre, profile, colour, segments=10, axis=axis)
    # Seeds speckle the face of the disc.
    for face in faces:
        if face.is_valid and (face.calc_center_median() - centre).dot(axis) > radius * 0.14 and rng.random() < 0.4:
            model.paint([face], mix(HEAD_DISC, albedo("timber_deep"), 0.55))
    frame = axis.to_track_quat("Z", "Y").to_matrix()
    for index in range(petals):
        angle = math.tau * (index + rng.uniform(-0.2, 0.2)) / petals
        out = frame @ Vector((math.cos(angle), math.sin(angle), 0.0))
        model.leaf(
            centre + out * radius * 0.82 + axis * radius * 0.02, out - axis * rng.uniform(0.05, 0.5), axis,
            radius * rng.uniform(0.62, 0.8), HEAD_PETAL, half_width=0.32, fold=0.5,
            value=rng.uniform(0.9, 1.05), shade_out=axis + UP * 0.5,
        )
    return faces


def tray(model, low, high, floor, rim, colour, floor_colour, wall=0.04):
    """An open tray of four boards round a floor."""
    (x0, y0, z0), (x1, y1, z1) = low, high
    model.box((x0, y0, z0), (x1, y0 + wall, z1), 0.012, colour, segments=1)
    model.box((x0, y1 - wall, z0), (x1, y1, z1), 0.012, colour * 0.96, segments=1)
    model.box((x0, y0 + wall - 0.004, z0), (x0 + wall, y1 - wall + 0.004, z1 - 0.004), 0.012, colour * 1.03, segments=1)
    model.box((x1 - wall, y0 + wall - 0.004, z0), (x1, y1 - wall + 0.004, z1 - 0.004), 0.012, colour * 1.03, segments=1)
    corners = [(x0 + wall, y0 + wall), (x1 - wall, y0 + wall), (x1 - wall, y1 - wall), (x0 + wall, y1 - wall)]
    flat(model, [(x, y, z0 + floor) for x, y in corners], floor_colour, (0, 0, 1))
    flat(model, [(x, y, z0 + 0.004) for x, y in corners], floor_colour * 0.7, (0, 0, -1))
    del rim


RACK_POST = 0.37
RACK_TOP = 0.985


def build_seed_drying_rack(obj, material):
    surface(material, SATIN)
    model = Model()
    rng = Random(53)
    dark, light = albedo("timber_dark"), albedo("timber_light")
    # Two chunky ends: a post on a long foot, braced fore and aft.
    for side in (-1, 1):
        x = side * RACK_POST
        model.box((x - 0.06, -0.31, 0.0), (x + 0.06, 0.31, 0.085), 0.022, dark * 0.92, segments=1, sharp_sides=("-z",))
        model.box((x - 0.052, -0.052, 0.04), (x + 0.052, 0.052, 0.9), 0.02, dark, segments=1)
        for end in (-1, 1):
            beam(model, (x, end * 0.25, 0.07), (x, end * 0.04, 0.33), 0.06, 0.055, light * 0.95)
    # The hanging rail across the top.
    model.box((-0.435, -0.05, 0.875), (0.435, 0.05, 0.965), 0.024, light, segments=1)
    inner = RACK_POST - 0.052
    # Lower tray: two heaps of seed.
    tray(model, (-inner, -0.27, 0.2), (inner, 0.27, 0.275), 0.022, 0.0, light * 0.97, dark * 0.85)
    seed_heap(model, (-0.14, 0.01, 0.222), 0.13, 0.085, rng, seeds=15, squash=(1.0, 1.45))
    seed_heap(
        model, (0.14, -0.01, 0.222), 0.125, 0.075, rng, seeds=15, squash=(1.0, 1.5),
        tones=("timber_dark", "nut_caramel"),
    )
    # Upper tray: seed heads laid out to dry.
    tray(model, (-inner, -0.22, 0.5), (inner, 0.22, 0.57), 0.022, 0.0, light * 1.02, dark * 0.85)
    for x, y, tilt in [(-0.19, 0.03, (-0.18, 0.1, 1.0)), (0.01, -0.04, (0.12, -0.2, 1.0)), (0.2, 0.04, (0.2, 0.14, 1.0))]:
        flower_head(model, (x, y, 0.562), tilt, 0.095, rng)
    # Bunches of seed plumes hang head down from the rail, fanned wide.
    stem = _yellow(albedo("hay_shade"))
    for x, lean in [(-0.21, 0.07), (0.0, -0.07), (0.21, 0.07)]:
        knot = Vector((x, 0.0, 0.872))
        for fan in (-1.0, 0.0, 1.0):
            down = Vector((fan * 0.42, lean * (1.6 - abs(fan)) * 4.0, -1.0)).normalized()
            start = knot + down * 0.075
            model.tube([knot + UP * 0.02, start], [0.011, 0.01], stem, segments=4, caps="flat")
            length = 0.2 - 0.025 * abs(fan)
            points = [start + down * length * t + Vector((fan * 0.02, 0.0, 0.0)) * t * t for t in (0.0, 0.25, 0.5, 0.75, 1.0)]
            radii = [0.013, 0.034, 0.04, 0.032, 0.014]
            faces = model.tube(points, radii, SEED_HEAD_TIP, segments=5)
            model.paint_verts(faces, lambda co, start=start, down=down, length=length: mix(
                SEED_HEAD_ROOT, SEED_HEAD_TIP * 1.04, smooth((co - start).dot(down) / length * 1.3),
            ))
        # Twine round the rail.
        model.box((x - 0.018, -0.056, 0.869), (x + 0.018, 0.056, 0.971), 0.006, albedo("cream"), segments=1)
    model.settle()
    fit_check(model, "SeedDryingRack", 0.44, RACK_TOP)
    return model.commit(obj)


# ============================================================ garden brazier
STEEL = 0.35
BRAZIER_TOP = 0.495
# The fire effect stands at 0.395 over the middle, 0.18 wide, with smoke
# above it (packages/js/src/gardenBrazier): nothing rises into that.
BRAZIER_FIRE = (0.395, 0.18)
PLATE = albedo("plate_grey")
SOOT = PLATE * 0.42
COAL = albedo("timber_deep") * 0.34
EMBER_HOT = albedo("pumpkin")
EMBER_GLOW = albedo("lantern_glow") * 1.08
CHAR = albedo("timber_deep") * 0.42


def build_garden_brazier(metal_obj, metal_material, ember_obj, ember_material):
    surface(metal_material, STEEL)
    surface(ember_material, SATIN)
    # ---- metal: bowl with a rolled rim, three legs on a ring, two handles.
    model = Model()
    bowl = [
        (0.0, 0.205), (0.13, 0.21), (0.235, 0.255), (0.3, 0.335), (0.322, 0.395),
        (0.338, 0.41), (0.345, 0.43), (0.336, 0.448), (0.315, 0.455), (0.294, 0.447),
        (0.284, 0.425), (0.262, 0.36), (0.2, 0.3), (0.0, 0.275),
    ]
    band = iter(range(len(bowl)))

    def bowl_colour(_r, _h):
        index = next(band)
        if index < 4:
            # Heat darkens the underside toward the middle.
            return mix(PLATE * 0.72, PLATE * 0.96, index / 3)
        if index < 9:
            return PLATE * (1.0 + 0.04 * (index - 4))
        return mix(PLATE * 0.7, SOOT, (index - 9) / 3)

    model.lathe((0, 0, 0), bowl, bowl_colour, segments=20)
    for index in range(3):
        angle = math.pi / 2 + math.tau * index / 3
        out = Vector((math.cos(angle), math.sin(angle), 0.0))
        beam(model, out * 0.205 + UP * 0.275, out * 0.335 + UP * 0.03, 0.078, 0.056, PLATE * 0.9)
        beam(model, out * 0.285 + UP * 0.02, out * 0.405 + UP * 0.02, 0.09, 0.04, PLATE * 0.8, radius=0.012)
    ring = [
        (0.268 * math.cos(math.pi / 2 + math.tau * i / 15), 0.268 * math.sin(math.pi / 2 + math.tau * i / 15), 0.14)
        for i in range(16)
    ]
    model.tube(ring, 0.015, PLATE * 0.84, segments=5, caps="flat")
    for side in (-1.0, 1.0):
        handle = [
            (side * (0.325 + 0.075 * math.cos(angle)), 0.075 * math.sin(angle), 0.418)
            for angle in [math.pi * (i / 8 - 0.5) for i in range(9)]
        ]
        model.tube(handle, 0.017, PLATE * 1.06, segments=6, caps="flat")
    model.settle()
    fit_check(model, "GardenBrazier metal", 0.44, BRAZIER_TOP)
    metal = model.commit(metal_obj)

    # ---- embers: a glowing bed of coals with three charred logs lying in.
    model = Model()
    rng = Random(61)
    bed = [(0.0, 0.362), (0.1, 0.358), (0.19, 0.345), (0.262, 0.33)]
    faces, _ = model.lathe((0, 0, 0), bed, COAL, segments=12)
    for face in faces:
        if not face.is_valid:
            continue
        pick = rng.random()
        model.paint([face], EMBER_GLOW if pick < 0.3 else EMBER_HOT if pick < 0.62 else COAL * rng.uniform(0.9, 1.3))
    for index in range(8):
        angle = math.tau * (index + rng.uniform(-0.3, 0.3)) / 8
        reach = rng.uniform(0.05, 0.2)
        size = rng.uniform(0.032, 0.046)
        height = 0.362 - 0.02 * (reach / 0.2) ** 2
        model.blob(
            (reach * math.cos(angle), reach * math.sin(angle), height - 0.004),
            (size, size * 0.8, size * 0.6),
            [COAL * 1.2, EMBER_HOT, COAL, EMBER_GLOW][index % 4], segments=6, rings=4,
            matrix=Matrix.Rotation(rng.uniform(0, math.tau), 3, "Z"),
        )
    for angle, inner, length, turn in [(0.55, 0.14, 0.135, 0.35), (2.75, 0.145, 0.13, -0.3), (4.6, 0.14, 0.135, 0.25)]:
        out = Vector((math.cos(angle), math.sin(angle), 0.0))
        across = Vector((-math.sin(angle), math.cos(angle), 0.0))
        start = out * inner + across * turn * 0.1 + UP * 0.33
        # Sunk in the coals beside the fire, leaning up the wall of the bowl.
        end = out * (inner + length) - across * turn * 0.06 + UP * 0.434
        faces = model.tube(
            [start, (start + end) / 2 + UP * 0.003, end], [0.04, 0.043, 0.041], CHAR,
            segments=7, caps="flat",
        )
        span = (end - start).length

        def shade(co, start=start, end=end, span=span):
            t = (co - start).dot(end - start) / (span * span)
            if t < 0.12:
                return EMBER_HOT
            return mix(CHAR * 0.8, albedo("trunk") * 0.8, smooth((t - 0.3) / 0.7))

        model.paint_verts(faces, shade)
    height, reach = BRAZIER_FIRE
    for vert in model.bm.verts:
        if vert.co.z > height and math.hypot(vert.co.x, vert.co.y) < reach - 0.02:
            raise RuntimeError(f"GardenBrazier embers reach into the fire at {tuple(round(c, 3) for c in vert.co)}")
    fit_check(model, "GardenBrazier embers", 0.44, BRAZIER_TOP)
    return metal + model.commit(ember_obj)
