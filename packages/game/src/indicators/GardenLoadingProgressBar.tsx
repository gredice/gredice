import { Progress } from '@gredice/ui/Progress';
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
    estimateGardenLoadingProgress,
    type GardenLoadingPhase,
    type GardenLoadingStage,
} from './gardenLoadingProgress';

const labels: Record<GardenLoadingPhase, string> = {
    runtime: 'Vrt se budi…',
    garden: 'Otvaramo vrtni plan…',
    models: 'Slažemo kockice…',
    scene: 'Još koji potez grabljama…',
};
const readInitialModels = () => 0;
const subscribeToNoModels = () => () => undefined;
const progressIntervalMs = 100;

export function GardenLoadingProgressBar({
    stage,
}: {
    stage: GardenLoadingStage;
}) {
    const source = typeof stage === 'string' ? null : stage;
    const modelProgress = useSyncExternalStore(
        source?.subscribeToLoadingProgress ?? subscribeToNoModels,
        source?.getModelProgress ?? readInitialModels,
        readInitialModels,
    );
    const phase =
        typeof stage === 'string'
            ? stage
            : modelProgress < 1
              ? 'models'
              : 'scene';
    const [displayed, setDisplayed] = useState(() => ({
        source,
        value: estimateGardenLoadingProgress(phase, 0, modelProgress).value,
    }));

    useEffect(() => {
        const startedAt = performance.now();
        let timer: ReturnType<typeof setTimeout>;
        const update = () => {
            const estimate = estimateGardenLoadingProgress(
                phase,
                performance.now() - startedAt,
                modelProgress,
            );
            setDisplayed((previous) => {
                // Starting a different garden can reset the estimate while
                // the cover is still visible during an interrupted switch.
                const value =
                    previous.source && previous.source !== source
                        ? estimate.value
                        : Math.max(previous.value, estimate.value);
                return value === previous.value && source === previous.source
                    ? previous
                    : { source, value };
            });
            if (estimate.animating)
                timer = setTimeout(update, progressIntervalMs);
        };
        update();
        return () => clearTimeout(timer);
    }, [modelProgress, phase, source]);

    return (
        <div className="relative mt-12 flex w-48 flex-col gap-2 text-center">
            <Progress
                aria-label="Procijenjeni napredak učitavanja vrta"
                className="h-2 bg-white/25"
                trackClassName="bg-white/90 transition-[width] ease-linear duration-150 motion-reduce:transition-none"
                value={displayed.value}
            />
            <span
                className="text-sm font-medium text-white [text-shadow:0_1px_3px_rgb(0_0_0_/_0.48)]"
                role="status"
            >
                {labels[phase]}
            </span>
        </div>
    );
}
