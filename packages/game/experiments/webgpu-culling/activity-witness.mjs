// Installed only by Playwright. Three's devtools observer gives us the real
// projected Scene, including meshes arriving after the first terrain receipt.
export function installActivityWitness() {
    const scene = globalThis.gardenPreviewScene();
    if (!scene) throw new Error('Missing Garden renderer projection');
    const roles = new Map();
    scene.traverse((mesh) => {
        if (!mesh.isMesh) return;
        const actor = mesh.userData.gardenPreviewActor;
        const role =
            actor ||
            (mesh.userData.gardenPreviewGrounding && 'grounding') ||
            (mesh.name.startsWith('Particles:') && mesh.name);
        if (role) roles.set(mesh, role);
    });
    let lastDraw = new Map();
    let mainCamera;
    let hidden;
    const restore = [];
    const priorBefore = scene.onBeforeRender;
    const priorAfter = scene.onAfterRender;
    scene.onBeforeRender = function (renderer, projected, camera, target) {
        priorBefore.call(this, renderer, projected, camera, target);
        if (projected.overrideMaterial || camera === mainCamera) return;
        mainCamera = camera;
        lastDraw = new Map();
        if (hidden) {
            for (const [mesh, role] of roles) {
                if (
                    mesh.visible &&
                    (role === hidden || role.split('/')[0] === hidden)
                ) {
                    mesh.visible = false;
                    restore.push(mesh);
                }
            }
        }
    };
    scene.onAfterRender = function (renderer, projected, camera, target) {
        priorAfter.call(this, renderer, projected, camera, target);
        if (camera !== mainCamera || projected.overrideMaterial) return;
        mainCamera = undefined;
        for (const mesh of restore) mesh.visible = true;
        restore.length = 0;
    };
    for (const [mesh, role] of roles) {
        const after = mesh.onAfterRender;
        mesh.onAfterRender = function (...args) {
            after.apply(this, args);
            if (args[2] !== mainCamera || args[1].overrideMaterial) return;
            const count = mesh.isInstancedMesh ? mesh.count : 1;
            if (!count) return;
            lastDraw.set(mesh, count);
            const draws = globalThis.gardenOpaqueGpuProbe.frame?.activity;
            if (draws) draws[role] = (draws[role] ?? 0) + count;
        };
    }
    const round = (values) => Array.from(values, (x) => Math.round(x * 1e4));
    globalThis.gardenActivityWitness = {
        hide(role) {
            hidden = role;
        },
        snapshot() {
            const objects = [];
            for (const [mesh, count] of lastDraw) {
                const material = mesh.material;
                objects.push({
                    role: roles.get(mesh),
                    name: mesh.name,
                    count,
                    vertices: mesh.geometry.getAttribute('position').count,
                    indices: mesh.geometry.index?.count ?? null,
                    drawRange: [
                        mesh.geometry.drawRange.start,
                        Number.isFinite(mesh.geometry.drawRange.count)
                            ? mesh.geometry.drawRange.count
                            : null,
                    ],
                    world: round(mesh.matrixWorld.elements),
                    instances: mesh.isInstancedMesh
                        ? round(
                              mesh.instanceMatrix.array.subarray(0, count * 16),
                          )
                        : [],
                    colors: mesh.instanceColor
                        ? round(mesh.instanceColor.array.subarray(0, count * 3))
                        : [],
                    color: mesh.userData.gardenPreviewGrounding
                        ? null
                        : (material.color?.getHex() ?? null),
                    opacity: material.opacity,
                    transparent: material.transparent,
                    depthTest: material.depthTest,
                    depthWrite: material.depthWrite,
                    order: mesh.renderOrder,
                    castShadow: mesh.castShadow,
                    receiveShadow: mesh.receiveShadow,
                });
            }
            return objects.sort((a, b) =>
                JSON.stringify(a).localeCompare(JSON.stringify(b)),
            );
        },
    };
}
