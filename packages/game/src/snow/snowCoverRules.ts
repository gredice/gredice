/**
 * Snow that is starting to settle or melting (GAME_ART.md "Weather >
 * Snow"): below `opaqueFrom` snow amount the overlay is a translucent,
 * even dusting whose opacity ramps smoothly with the amount on each face
 * (`ramp`, on the amount times the face's slope cover), worked out per
 * fragment without the per-vertex noise, so it never shows the mesh's
 * triangles. From `opaqueFrom` it is opaque again (the full-cover look,
 * cut by the noise), so fully covered props stay in the static cache.
 */
export const snowCoverRules = {
    ramp: [0.02, 0.12],
    opaqueFrom: 0.3,
    /**
     * Share of a slow-settling surface's settle range (`settleCm`) after
     * which its dusting grows its thickness, reaching the normal thickness
     * at the end of the range. Before it the see-through dusting lies flat,
     * so its edge skirts draw no light lines along tile joints (grass: below
     * about 2.9 cm). From it the snow thickens with the cover, so grass has
     * its normal thickness from 3.5 cm: tufts and lips bury gradually,
     * verges show no green line, and the integrated ground snow (from
     * 5.4 cm) and the opaque cover (from 6 cm) take over without a height
     * step.
     */
    settleThicknessFrom: 0.8,
    /**
     * How far up a face must look (its normal's up component) for snow to
     * lie on it: none below the first value, so walls and trunks stay bare,
     * and as much as the surface's `slopeExponent` gives from the second.
     */
    lyingSlope: [0.22, 0.62],
    /**
     * How far the shell is drawn toward the camera, in world units, so the
     * surface under it never shows through where the snow is thin. A fixed
     * distance, the same at every zoom, pixel density and GPU.
     */
    shellDepthBias: 0.004,
} as const;
