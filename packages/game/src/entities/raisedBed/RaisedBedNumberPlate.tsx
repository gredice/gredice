import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import {
    CanvasTexture,
    ExtrudeGeometry,
    LinearFilter,
    LinearMipmapLinearFilter,
    Shape,
    ShapeGeometry,
    SRGBColorSpace,
} from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useSceneRenderRequest } from '../../scene/SceneTime';
import { seasonalRoles } from '../../scene/seasonalRoles';
import { useGardenInitialDetail } from '../../scene/useGardenInitialDetail';
import { useGameState } from '../../useGameState';
import {
    getRaisedBedNumberPlateTransform,
    getRaisedBedNumberPlateWidth,
    type RaisedBedNumberPlateFace,
    type RaisedBedNumberPlatePlacement,
    raisedBedNumberPlateDepth,
    raisedBedNumberPlateHeight,
    resolveRaisedBedNumberPlateFace,
    resolveRaisedBedNumberPlateLabel,
} from './raisedBedNumberPlatePlacement';

// Albedo, not the colour players see (GAME_ART.md). The plate is the plate
// grey role, #938b82 on a sunlit face: a warm neutral, so the shade veil
// turns it slate instead of blue. The number is the cream neutral. Both are
// lit like the bed, so the number keeps its contrast at every time of day.
const plateColor = '#5b5651';
const numberColor = seasonalRoles.cream.albedo;
const plateRoughness = 0.4;

/** Radius of the plate's corners. */
const plateCornerRadius = 0.03;
/** Bevel of the plate's edges, and the margin the face keeps from them. */
const plateBevel = 0.014;
const textureHeight = 160;
const fallbackFontFamily = 'Arial, sans-serif';
const fontWeight = 800;
// Layout of the number on the face, as fractions of the face height: a
// right-aligned number over a line that runs in from the left, as painted on
// the real plates.
const horizontalPadding = 0.16;
const numberFontSize = 0.84;
const minimumFontSize = 0.3;
const underlineGap = 0.09;
const underlineThickness = 0.1;

/** Read the font inherited by this scene, including route-scoped embeds. */
function resolveNumberPlateFontFamily(element: HTMLCanvasElement) {
    const family = getComputedStyle(element)
        .getPropertyValue('--font-montserrat')
        .trim();
    return family ? `${family}, ${fallbackFontFamily}` : fallbackFontFamily;
}

function numberPlateFont(fontSize: number, fontFamily: string) {
    return `${fontWeight} ${fontSize}px ${fontFamily}`;
}

function roundedRectangle(width: number, height: number, radius: number) {
    const right = width / 2;
    const top = height / 2;
    const corner = Math.max(Math.min(radius, right, top), 0.001);
    const shape = new Shape();
    shape.moveTo(-right + corner, -top);
    shape.lineTo(right - corner, -top);
    shape.absarc(right - corner, -top + corner, corner, -Math.PI / 2, 0);
    shape.lineTo(right, top - corner);
    shape.absarc(right - corner, top - corner, corner, 0, Math.PI / 2);
    shape.lineTo(-right + corner, top);
    shape.absarc(-right + corner, top - corner, corner, Math.PI / 2, Math.PI);
    shape.lineTo(-right, -top + corner);
    shape.absarc(
        -right + corner,
        -top + corner,
        corner,
        Math.PI,
        Math.PI * 1.5,
    );
    return shape;
}

/** The plate's body: a rounded rectangle with bevelled edges, centred. */
function createNumberPlateBodyGeometry(width: number) {
    const depth = raisedBedNumberPlateDepth - plateBevel * 2;
    const extruded = new ExtrudeGeometry(
        roundedRectangle(
            width - plateBevel * 2,
            raisedBedNumberPlateHeight - plateBevel * 2,
            plateCornerRadius - plateBevel,
        ),
        {
            bevelEnabled: true,
            bevelSegments: 2,
            bevelSize: plateBevel,
            bevelThickness: plateBevel,
            curveSegments: 5,
            depth,
        },
    );
    extruded.translate(0, 0, -depth / 2);
    const geometry = toCreasedNormals(extruded, 0.6);
    extruded.dispose();
    return geometry;
}

/** The flat face inside the bevel, with the number texture stretched over it. */
function createNumberPlateFaceGeometry(width: number, height: number) {
    const geometry = new ShapeGeometry(
        roundedRectangle(width, height, plateCornerRadius - plateBevel),
        5,
    );
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let index = 0; index < position.count; index++) {
        uv.setXY(
            index,
            position.getX(index) / width + 0.5,
            position.getY(index) / height + 0.5,
        );
    }
    uv.needsUpdate = true;
    return geometry;
}

/** Paints the face: the plate colour, the number and the line under it. */
function drawNumberPlateFace(
    canvas: HTMLCanvasElement,
    label: string,
    fontFamily: string,
) {
    const context = canvas.getContext('2d');
    if (!context) return;

    const padding = textureHeight * horizontalPadding;
    const maximumWidth = canvas.width - padding * 2;
    let fontSize = textureHeight * numberFontSize;
    context.font = numberPlateFont(fontSize, fontFamily);
    const widthAtFullSize = context.measureText(label).width;
    if (widthAtFullSize > maximumWidth) {
        fontSize = Math.max(
            textureHeight * minimumFontSize,
            (fontSize * maximumWidth) / widthAtFullSize,
        );
        context.font = numberPlateFont(fontSize, fontFamily);
    }

    context.fillStyle = plateColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = numberColor;
    context.textAlign = 'right';
    context.textBaseline = 'alphabetic';
    // Digits have no descenders, so the number is as high as its ascent.
    const numberHeight =
        context.measureText(label).actualBoundingBoxAscent || fontSize * 0.7;
    const gap = textureHeight * underlineGap;
    const thickness = textureHeight * underlineThickness;
    const baseline =
        (textureHeight - numberHeight - gap - thickness) / 2 + numberHeight;
    context.fillText(label, canvas.width - padding, baseline, maximumWidth);
    context.fillRect(padding, baseline + gap, maximumWidth, thickness);
}

function createNumberPlateFaceTexture(
    label: string,
    aspect: number,
    fontFamily: string,
) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(textureHeight * aspect);
    canvas.height = textureHeight;
    drawNumberPlateFace(canvas, label, fontFamily);

    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    // The plate is a few dozen pixels on screen and seen at an angle, so it
    // is always minified.
    texture.generateMipmaps = true;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    // Load the primary face used for the number. An unavailable local face
    // later in Next's fallback stack can reject a load of the whole stack.
    const primaryFamily = fontFamily.split(',', 1)[0] ?? fallbackFontFamily;
    const font = numberPlateFont(textureHeight, primaryFamily);
    const pendingFont =
        document.fonts && !document.fonts.check(font, label) ? font : null;
    return { canvas, pendingFont, texture };
}

/**
 * The texture of a plate's face. A plate drawn before the garden font has
 * loaded shows the fallback font and is redrawn once the font is there.
 */
function useNumberPlateFaceTexture(label: string, aspect: number) {
    const element = useThree((state) => state.gl.domElement);
    const fontFamily = useMemo(
        () => resolveNumberPlateFontFamily(element),
        [element],
    );
    const requestRender = useSceneRenderRequest();
    const { canvas, pendingFont, texture } = useMemo(
        () => createNumberPlateFaceTexture(label, aspect, fontFamily),
        [aspect, fontFamily, label],
    );

    const [settled, setSettled] = useState<{
        texture: CanvasTexture;
        failed: boolean;
    } | null>(null);
    useGardenInitialDetail(
        pendingFont !== null && settled?.texture !== texture,
        settled?.texture === texture && settled.failed,
    );
    useEffect(() => {
        if (pendingFont === null) return;

        let cancelled = false;
        document.fonts
            .load(pendingFont, label)
            .then(() => {
                if (cancelled) return;
                drawNumberPlateFace(canvas, label, fontFamily);
                texture.needsUpdate = true;
                setSettled({ texture, failed: false });
                requestRender('raised-bed-number-plate-font');
            })
            // The fallback font stays on the plate.
            .catch(() => {
                if (!cancelled) setSettled({ texture, failed: true });
            });
        return () => {
            cancelled = true;
        };
    }, [canvas, fontFamily, label, pendingFont, requestRender, texture]);

    useEffect(() => () => texture.dispose(), [texture]);

    return texture;
}

/**
 * The grey plate with the bed's physical id on the outside of the frame, as
 * on the real beds at the farm. Mount it once in each of the bed's segments, in
 * that segment's own space. Only the segment carrying the visible plate
 * renders it, and beds without a physical id have no plate.
 */
export function RaisedBedSegmentNumberPlate({
    physicalId,
    placement,
    shapeRotation,
}: {
    physicalId: string | null | undefined;
    placement?: RaisedBedNumberPlatePlacement;
    shapeRotation: number;
}) {
    const worldRotation = useGameState((state) => state.worldRotation);
    const label = resolveRaisedBedNumberPlateLabel(physicalId);
    const face = resolveRaisedBedNumberPlateFace(
        shapeRotation,
        worldRotation,
        placement,
    );

    if (!label || !face) return null;

    return <RaisedBedNumberPlate face={face} label={label} />;
}

function RaisedBedNumberPlate({
    face,
    label,
}: {
    face: RaisedBedNumberPlateFace;
    label: string;
}) {
    const width = getRaisedBedNumberPlateWidth(label);
    const faceWidth = width - plateBevel * 2;
    const faceHeight = raisedBedNumberPlateHeight - plateBevel * 2;
    const bodyGeometry = useMemo(
        () => createNumberPlateBodyGeometry(width),
        [width],
    );
    const faceGeometry = useMemo(
        () => createNumberPlateFaceGeometry(faceWidth, faceHeight),
        [faceHeight, faceWidth],
    );
    const texture = useNumberPlateFaceTexture(label, faceWidth / faceHeight);
    const { position, rotationY } = getRaisedBedNumberPlateTransform(
        face,
        width,
    );

    useEffect(() => () => bodyGeometry.dispose(), [bodyGeometry]);
    useEffect(() => () => faceGeometry.dispose(), [faceGeometry]);

    return (
        <group
            name="RaisedBed:NumberPlate"
            position={position}
            rotation={[0, rotationY, 0]}
        >
            <mesh geometry={bodyGeometry} receiveShadow>
                <meshStandardMaterial
                    color={plateColor}
                    metalness={0}
                    roughness={plateRoughness}
                />
            </mesh>
            <mesh
                geometry={faceGeometry}
                name="RaisedBed:NumberPlateFace"
                position={[0, 0, raisedBedNumberPlateDepth / 2 + 0.0015]}
                raycast={() => null}
                receiveShadow
            >
                <meshStandardMaterial
                    map={texture}
                    metalness={0}
                    polygonOffset
                    polygonOffsetFactor={-1}
                    roughness={plateRoughness}
                />
            </mesh>
        </group>
    );
}
