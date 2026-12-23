import { useContext, useEffect } from 'react';
import { GardenInitialRevealContext } from './GardenInitialRevealContext';
import { useSceneRuntimeVisible } from './SceneTime';

const coverPollMs = 100;
const settleMs = 1_500;

/**
 * Runs `prepare` once the busy first moments of a scene are over. A garden
 * spends most of them under its loading cover, so work that is needed soon can
 * start as the cover lifts (`atReveal`).
 */
export function useSettledGardenEffect(
    prepare: () => void,
    enabled: boolean,
    { atReveal = false } = {},
) {
    const initialReveal = useContext(GardenInitialRevealContext);
    const runtimeVisible = useSceneRuntimeVisible();

    useEffect(() => {
        if (!enabled || !runtimeVisible) return;
        const delayMs = initialReveal && atReveal ? 0 : settleMs;
        let timer: ReturnType<typeof setTimeout>;
        const wait = () => {
            timer = initialReveal?.covered
                ? setTimeout(wait, coverPollMs)
                : setTimeout(prepare, delayMs);
        };
        wait();
        return () => clearTimeout(timer);
    }, [atReveal, enabled, initialReveal, prepare, runtimeVisible]);
}
