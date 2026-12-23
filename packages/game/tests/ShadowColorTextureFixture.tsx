import { useEffect, useState } from 'react';
import {
    AmbientLight,
    BoxGeometry,
    DirectionalLight,
    Mesh,
    MeshStandardMaterial,
    PerspectiveCamera,
    PlaneGeometry,
    Scene,
    WebGLRenderer,
    WebGLRenderTarget,
} from 'three';
import { shrinkShadowColorTexture } from '../src/scene/shadowColorTexture';

const width = 160;
const height = 120;

/** Draws a box over a plane and reads the picture and the shadow map back. */
function drawScene({ castShadow = true, shrink = false } = {}) {
    const renderer = new WebGLRenderer({ antialias: false });
    const gl = renderer.getContext();
    if (!(gl instanceof WebGL2RenderingContext)) {
        throw new Error('WebGL 2 renderer unavailable');
    }
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;

    const material = new MeshStandardMaterial();
    const box = new Mesh(new BoxGeometry(1, 1, 1), material);
    box.castShadow = true;
    box.position.y = 0.8;
    const ground = new Mesh(new PlaneGeometry(6, 6), material);
    ground.receiveShadow = true;
    ground.rotation.x = -Math.PI / 2;
    const light = new DirectionalLight('white', 3);
    light.castShadow = castShadow;
    light.position.set(2, 3, 1);
    if (shrink) shrinkShadowColorTexture(light.shadow);
    const scene = new Scene();
    scene.add(new AmbientLight(), box, ground, light);
    const camera = new PerspectiveCamera(45, width / height, 0.1, 20);
    camera.position.set(3, 3, 3);
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    let colorBits: unknown[] = [];
    if (light.shadow.map instanceof WebGLRenderTarget) {
        renderer.setRenderTarget(light.shadow.map);
        colorBits = [
            gl.FRAMEBUFFER_ATTACHMENT_RED_SIZE,
            gl.FRAMEBUFFER_ATTACHMENT_GREEN_SIZE,
            gl.FRAMEBUFFER_ATTACHMENT_BLUE_SIZE,
            gl.FRAMEBUFFER_ATTACHMENT_ALPHA_SIZE,
        ].map((size) =>
            gl.getFramebufferAttachmentParameter(
                gl.FRAMEBUFFER,
                gl.COLOR_ATTACHMENT0,
                size,
            ),
        );
    }
    const error = gl.getError();
    renderer.dispose();
    renderer.forceContextLoss();
    return { colorBits, error, pixels };
}

function countChangedPixels(before: Uint8Array, after: Uint8Array) {
    let changed = 0;
    for (let index = 0; index < before.length; index += 4) {
        if (
            before[index] !== after[index] ||
            before[index + 1] !== after[index + 1] ||
            before[index + 2] !== after[index + 2]
        ) {
            changed += 1;
        }
    }
    return changed;
}

export function ShadowColorTextureFixture() {
    const [result, setResult] = useState('');

    useEffect(() => {
        const original = drawScene();
        const smaller = drawScene({ shrink: true });
        const unshadowed = drawScene({ castShadow: false });
        setResult(
            JSON.stringify({
                changedPixels: countChangedPixels(
                    original.pixels,
                    smaller.pixels,
                ),
                colorBits: {
                    original: original.colorBits,
                    smaller: smaller.colorBits,
                },
                error: original.error || smaller.error,
                shadowPixels: countChangedPixels(
                    original.pixels,
                    unshadowed.pixels,
                ),
            }),
        );
    }, []);

    return <output>{result}</output>;
}
