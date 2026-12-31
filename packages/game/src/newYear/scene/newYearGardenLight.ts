import { type AmbientLight, Color, MathUtils } from 'three';
import type { FireworkLight } from '../fireworks/fireworkField';

/** How much of the night's own light a full sky adds. */
const strongest = 1.05;
const tint = 0.6;
/** Slow enough that a barrage is one glow, not a row of flashes. */
const damping = 3.2;

/**
 * Lets the fireworks shine on the garden through the scene's own ambient
 * light. No light is added or removed, as that would relink every lit
 * material in the garden.
 */
export function createNewYearGardenLight(light: AmbientLight) {
    const base = { color: light.color.clone(), intensity: light.intensity };
    const written = { color: light.color.clone(), intensity: light.intensity };
    const burst = new Color();
    const glow = new Color(1, 1, 1);
    let strength = 0;

    /**
     * Follows the scene when it changes the light, such as at nightfall. It
     * writes the colour and the intensity apart, so they are read apart.
     */
    function readBase() {
        if (light.intensity !== written.intensity) {
            base.intensity = light.intensity;
        }
        if (!light.color.equals(written.color)) base.color.copy(light.color);
    }

    return {
        update(sky: FireworkLight, delta: number) {
            readBase();
            const step = 1 - Math.exp(-damping * delta);
            strength += (sky.strength - strength) * step;
            if (sky.strength > 0.01) {
                glow.lerp(burst.setRGB(sky.r, sky.g, sky.b), step);
            }
            if (strength < 0.002) {
                light.intensity = base.intensity;
                light.color.copy(base.color);
            } else {
                light.intensity = base.intensity * (1 + strength * strongest);
                light.color
                    .copy(base.color)
                    .lerp(glow, MathUtils.clamp(strength * tint, 0, 1));
            }
            written.intensity = light.intensity;
            written.color.copy(light.color);
        },
        restore() {
            readBase();
            light.intensity = base.intensity;
            light.color.copy(base.color);
            written.intensity = light.intensity;
            written.color.copy(light.color);
        },
    };
}

export type NewYearGardenLight = ReturnType<typeof createNewYearGardenLight>;
