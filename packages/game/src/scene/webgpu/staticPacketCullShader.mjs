export const staticPacketCullShader = `
struct Packet {
    sphereFirst: u32,
    sphereCount: u32,
    rangeFirst: u32,
    rangeCount: u32,
    slotFirst: u32,
    firstVertex: u32,
    vertexCount: u32,
    castsShadow: u32,
}

struct Range {
    firstVertex: u32,
    vertexCount: u32,
    group: u32,
    unused: u32,
}

struct Draw {
    vertexCount: u32,
    instanceCount: u32,
    firstVertex: u32,
    firstInstance: u32,
}

struct Views {
    planes: array<vec4f, 12>,
}

@group(0) @binding(0) var<uniform> views: Views;
@group(0) @binding(1) var<storage, read> packets: array<Packet>;
@group(0) @binding(2) var<storage, read> spheres: array<vec4f>;
@group(0) @binding(3) var<storage, read> ranges: array<Range>;
@group(0) @binding(4) var<storage, read_write> commands: array<Draw>;

// Keep marginal spheres when Float32 plane math could round across a boundary.
fn sphereVisible(sphere: vec4f, view: u32) -> bool {
    for (var index = 0u; index < 6u; index++) {
        let plane = views.planes[view * 6u + index];
        let tolerance = 0.000002 * (dot(abs(sphere.xyz), abs(plane.xyz)) + abs(plane.w) + abs(sphere.w) + 1.0);
        if (dot(plane.xyz, sphere.xyz) + plane.w < -sphere.w - tolerance) {
            return false;
        }
    }
    return true;
}

@compute @workgroup_size(32)
fn cull(@builtin(global_invocation_id) id: vec3u) {
    if (id.x >= arrayLength(&packets)) {
        return;
    }
    let packet = packets[id.x];
    let slotsPerView = arrayLength(&commands) / 2u;
    let slot = id.y * slotsPerView + packet.slotFirst;
    for (var index = 0u; index <= packet.rangeCount; index++) {
        commands[slot + index] = Draw(0u, 1u, 0u, 0u);
    }
    if (id.y == 1u && packet.castsShadow == 0u) {
        return;
    }

    var visible = 0u;
    var allVisible = true;
    for (var group = 0u; group < packet.sphereCount; group++) {
        if (sphereVisible(spheres[packet.sphereFirst + group], id.y)) {
            visible |= 1u << group;
        } else {
            allVisible = false;
        }
    }
    if (allVisible) {
        commands[slot] = Draw(packet.vertexCount, 1u, packet.firstVertex, 0u);
        return;
    }

    var leader = 0u;
    var end = 0u;
    for (var index = 0u; index < packet.rangeCount; index++) {
        let range = ranges[packet.rangeFirst + index];
        if ((visible & (1u << range.group)) == 0u || range.vertexCount == 0u) {
            leader = 0u;
            continue;
        }
        if (leader != 0u && range.firstVertex == end) {
            commands[leader].vertexCount += range.vertexCount;
        } else {
            leader = slot + 1u + index;
            commands[leader] = Draw(range.vertexCount, 1u, range.firstVertex, 0u);
        }
        end = range.firstVertex + range.vertexCount;
    }
}
`;
