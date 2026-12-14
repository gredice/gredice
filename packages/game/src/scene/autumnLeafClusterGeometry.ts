import {
    BufferGeometry,
    Color,
    Float32BufferAttribute,
    Quaternion,
    Vector3,
} from 'three';
import { createAutumnLeafGeometry } from './autumnLeafGeometry';
import { seasonalRoles } from './seasonalRoles';

// Settled leaves in three of the canopy roles (GAME_ART "Seasonal roles").
const settledLeafColors = [
    seasonalRoles.autumnGold.albedo,
    seasonalRoles.autumnOrange.albedo,
    seasonalRoles.autumnRed.albedo,
];

// A 30° tilt from the long axis keeps a full-sized leaf on a narrow slat or rim.
const singleLeaves = {
    'single-x': {
        palette: [seasonalRoles.autumnGold.albedo],
        yaw: Math.PI / 3,
    },
    'single-z': {
        palette: [seasonalRoles.autumnRed.albedo],
        yaw: -Math.PI / 6,
    },
};

/** Numbers are quarter turns of the three-leaf ground cluster. */
export type AutumnLeafVariant = number | keyof typeof singleLeaves;

export function createAutumnLeafClusterGeometry(
    gradientX: number,
    gradientZ: number,
    variant: AutumnLeafVariant,
) {
    const positions: number[] = [];
    const colors: number[] = [];
    const { palette, yaw } =
        typeof variant === 'number'
            ? { palette: settledLeafColors, yaw: (variant * Math.PI) / 2 }
            : singleLeaves[variant];
    for (const [index, hex] of palette.entries()) {
        const source = createAutumnLeafGeometry();
        const leaf = source.toNonIndexed();
        source.dispose();
        leaf.scale(0.8, 0.8, 0.8);
        leaf.rotateX(-Math.PI / 2);
        if (typeof variant === 'number') {
            leaf.rotateY(index * 2.3);
            leaf.translate(
                (index - 1) * 0.045,
                index * 0.006,
                (index % 2) * 0.03,
            );
        }
        positions.push(...leaf.attributes.position.array);
        const color = new Color(hex);
        for (let vertex = 0; vertex < leaf.attributes.position.count; vertex++)
            colors.push(color.r, color.g, color.b);
        leaf.dispose();
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.rotateY(yaw);
    geometry.applyQuaternion(
        new Quaternion().setFromUnitVectors(
            new Vector3(0, 1, 0),
            new Vector3(-gradientX, 1, -gradientZ).normalize(),
        ),
    );
    geometry.computeVertexNormals();
    return geometry;
}
