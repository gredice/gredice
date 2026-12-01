/** One stage of a planted field's lifecycle, as its growth bar draws it. */
export type RaisedBedFieldGrowthStage = {
    /** Share of the whole lifecycle, 0-100. */
    percentage: number;
    /** How far the stage has come, 0-100. */
    value: number;
};

function clampPercent(value: number) {
    return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
}

/**
 * How far a planted field has come through its lifecycle, 0-100. Each stage
 * (germination, growth and harvest, or germination and seedling in the
 * greenhouse) counts for its share of the lifecycle, filled as far as the
 * stage has come: the same stages the field's progress ring used to draw.
 */
export function raisedBedFieldGrowthProgress(
    stages: readonly RaisedBedFieldGrowthStage[],
) {
    const total = stages.reduce(
        (sum, stage) => sum + clampPercent(stage.percentage),
        0,
    );
    if (total <= 0) {
        return 0;
    }

    const done = stages.reduce(
        (sum, stage) =>
            sum +
            (clampPercent(stage.percentage) * clampPercent(stage.value)) / 100,
        0,
    );
    return Math.round((done / total) * 100);
}

/** The accessible text of a field's growth bar. */
export function raisedBedFieldGrowthLabel(progress: number) {
    return `Napredak rasta ${clampPercent(Math.round(progress)).toString()} %`;
}
