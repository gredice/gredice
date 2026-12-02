/**
 * The sizes of an orthographic view, from the camera zoom (CSS pixels per
 * world unit) and the canvas size in CSS pixels. The weather frame takes its
 * view from here, and so does the magic snow block's snowfall where there is
 * no weather frame (`useStandaloneMagicSnowFrame`), so both size their
 * flakes alike.
 */
export function resolveWeatherViewSize(
    zoom: number,
    size: { width: number; height: number },
) {
    const pixelsPerUnit = Math.max(1e-6, zoom);
    return {
        widthPx: size.width,
        heightPx: size.height,
        pixelsPerUnit,
        halfWidth: size.width / 2 / pixelsPerUnit,
        halfHeight: size.height / 2 / pixelsPerUnit,
    };
}
