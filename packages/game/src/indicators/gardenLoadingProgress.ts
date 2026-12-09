export type GardenLoadingProgressSource = {
    subscribeToLoadingProgress: (listener: () => void) => () => void;
    getModelProgress: () => number;
};

export type GardenLoadingStage =
    | 'runtime'
    | 'garden'
    | GardenLoadingProgressSource;
export type GardenLoadingPhase = 'runtime' | 'garden' | 'models' | 'scene';

// The ranges reserve time for the runtime, data, and final draw even on
// cache hits. Durations approximate the production startup captures.
const phases = {
    runtime: { start: 5, end: 34, durationMs: 1_000 },
    garden: { start: 34, end: 46, durationMs: 500 },
    models: { start: 46, end: 82, durationMs: 700 },
    scene: { start: 82, end: 97, durationMs: 550 },
};

export function estimateGardenLoadingProgress(
    phase: GardenLoadingPhase,
    elapsedMs: number,
    modelProgress: number,
) {
    const { start, end, durationMs } = phases[phase];
    const elapsedFraction = Math.min(1, Math.max(0, elapsedMs / durationMs));
    const eased = 1 - (1 - elapsedFraction) ** 2;
    // Between decode receipts, ease into only a small part of the unconfirmed
    // model work. A stalled request cannot move the bar through the phase.
    const fraction =
        phase === 'models'
            ? modelProgress + eased * Math.min(0.13, (1 - modelProgress) * 0.45)
            : eased;
    return {
        value: Math.round(start + (end - start) * fraction),
        animating: elapsedFraction < 1,
    };
}
