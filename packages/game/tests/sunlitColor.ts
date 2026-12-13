// A sunlit top face shows its albedo times this gain, then Khronos neutral
// tone mapping (as assets/scripts/party_style.py models it).
const sunlitGain = 3.2;

function srgbToLinear(channel: number) {
    return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(channel: number) {
    const clamped = Math.min(1, Math.max(0, channel));
    return clamped <= 0.0031308
        ? clamped * 12.92
        : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

function neutralToneMap(color: number[]) {
    const start = 0.8 - 0.04;
    const desaturation = 0.15;
    const lowest = Math.min(...color);
    const offset = lowest < 0.08 ? lowest - 6.25 * lowest * lowest : 0.04;
    const shifted = color.map((channel) => channel - offset);
    const peak = Math.max(...shifted);
    if (peak < start) return shifted;
    const d = 1 - start;
    const newPeak = 1 - (d * d) / (peak + d - start);
    const scaled = shifted.map((channel) => (channel * newPeak) / peak);
    const g = 1 - 1 / (desaturation * (peak - newPeak) + 1);
    return scaled.map((channel) => channel * (1 - g) + newPeak * g);
}

export function channels(hex: string) {
    return [1, 3, 5].map(
        (index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255,
    );
}

/** sRGB channels (0 to 1) a sunlit top face shows for an sRGB hex or linear RGB albedo. */
export function onScreen(albedo: string | number[]) {
    const linear =
        typeof albedo === 'string'
            ? channels(albedo).map(srgbToLinear)
            : albedo;
    return neutralToneMap(linear.map((channel) => channel * sunlitGain)).map(
        linearToSrgb,
    );
}
