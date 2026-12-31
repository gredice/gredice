import {
    getLitSurfacePatchMarker,
    installLitSurfacePatch,
} from './litSurfaceShaderChunks';

/**
 * Strength of the sky-coloured rim on rounded surfaces. It scales with the
 * hemisphere light, so it follows time of day and weather by itself.
 */
export const skyRimStrength = 0.055;

/**
 * GLSL for a soft sky-coloured rim on every lit standard material, on the
 * edges that face up and away from the camera. Under an orthographic camera
 * a rounded shape otherwise shades like a flat disc; the rim gives it the
 * soft toy edge of GAME_ART.md. Flat faces of boxes barely change, because
 * the rim only builds up where a surface turns away from the view.
 */
export function buildSkyRimShaderChunk() {
    return `${getLitSurfacePatchMarker('sky-rim')}#if defined( STANDARD ) && defined( RE_IndirectDiffuse )
// Since r188, ambient and hemisphere fills also produce specular light.
// Keep the authored rim as the only sky reflection in the garden.
#ifndef USE_ENVMAP
    reflectedLight.indirectSpecular = vec3( 0.0 );
#endif
#if NUM_HEMI_LIGHTS > 0
{
    float skyRimFacing = saturate( dot( geometryNormal, geometryViewDir ) );
    float skyRimUp = dot( geometryNormal, hemisphereLights[ 0 ].direction );
    // Fades out on the last sliver before the silhouette, where a single
    // aliased pixel row otherwise shows a light fringe against the sky.
    float skyRim = pow( 1.0 - skyRimFacing, 3.0 ) *
        smoothstep( 0.0, 0.08, skyRimFacing ) *
        smoothstep( -0.15, 0.65, skyRimUp );
    reflectedLight.indirectDiffuse += hemisphereLights[ 0 ].skyColor * ( skyRim * ${skyRimStrength.toFixed(4)} );
}
#endif
#endif
`;
}

/**
 * Adds the sky rim to `lights_fragment_end`, after the surface gradient
 * whichever is installed first (`litSurfaceShaderChunks.ts`). It edits a
 * shared three.js shader chunk, so it must run before the first material
 * compiles. Calling it again does nothing.
 */
export function installSkyRimShaderChunk() {
    installLitSurfacePatch('sky-rim', buildSkyRimShaderChunk());
}
