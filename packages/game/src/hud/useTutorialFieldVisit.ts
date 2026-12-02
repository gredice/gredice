import { useEffect, useState } from 'react';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import type {
    TutorialChecklistTask,
    TutorialFieldTarget,
} from '../hooks/useTutorialChecklist';
import {
    useCurrentGardenIdParam,
    useRaisedBedCloseupParams,
} from '../useUrlState';

export type TutorialFieldVisit = {
    field: TutorialFieldTarget;
    task: TutorialChecklistTask;
    tab: 'diary' | 'lifecycle';
};

function isFieldTabOpen({ field, tab }: TutorialFieldVisit) {
    const selector =
        `[role="dialog"][data-open] [data-plant-details-tab="${tab}"]` +
        `[data-plant-details-garden="${field.gardenId.toString()}"]` +
        `[data-plant-details-bed="${field.raisedBedId.toString()}"]` +
        `[data-plant-details-position="${field.positionIndex.toString()}"]` +
        '[data-plant-details-confirmed="true"]:not([hidden])';
    const panel = document.querySelector(selector);
    return Boolean(
        panel?.getClientRects().length &&
            !panel.closest('[inert], [aria-hidden="true"]'),
    );
}

export function useTutorialFieldVisit(
    onReached: (visit: TutorialFieldVisit) => Promise<void>,
) {
    const [visit, setVisit] = useState<TutorialFieldVisit | null>(null);
    const [failed, setFailed] = useState(false);
    const { data: currentGarden } = useCurrentGarden();
    const [, setGardenId] = useCurrentGardenIdParam();
    const [, setBed] = useRaisedBedCloseupParams();
    const targetGardenId = currentGarden?.id;
    const targetBedName = currentGarden?.raisedBeds.find(
        (bed) => bed.id === visit?.field.raisedBedId && bed.isValid,
    )?.name;

    async function open(task: TutorialChecklistTask) {
        const field =
            task.plantedFields?.find(
                (candidate) =>
                    candidate.gardenId === targetGardenId &&
                    currentGarden?.raisedBeds.some(
                        (bed) =>
                            bed.id === candidate.raisedBedId && bed.isValid,
                    ),
            ) ??
            task.plantedFields?.find(
                (candidate) => candidate.gardenId !== targetGardenId,
            );
        setFailed(!field);
        if (!field) return;

        setVisit({
            field,
            task,
            tab: task.actionTarget === 'diary' ? 'diary' : 'lifecycle',
        });
        if (field.gardenId !== targetGardenId) {
            try {
                await setGardenId(field.gardenId);
            } catch {
                setVisit(null);
                setFailed(true);
            }
        }
    }

    useEffect(() => {
        if (!visit) return;
        const timeout = window.setTimeout(() => {
            setVisit(null);
            setFailed(true);
        }, 12_000);
        return () => window.clearTimeout(timeout);
    }, [visit]);

    useEffect(() => {
        if (!visit || targetGardenId !== visit.field.gardenId) {
            return;
        }
        if (!targetBedName) {
            setVisit(null);
            setFailed(true);
            return;
        }

        let reached = false;
        let cancelled = false;
        const check = () => {
            if (reached || cancelled || !isFieldTabOpen(visit)) return;
            reached = true;
            observer.disconnect();
            setVisit(null);
            void onReached(visit).catch(() => setFailed(true));
        };
        const observer = new MutationObserver(check);

        // The garden-change effect clears bed parameters. Run after that commit
        // before selecting the destination bed and observing its actual content.
        const start = requestAnimationFrame(() => {
            observer.observe(document.body, {
                attributeFilter: [
                    'aria-hidden',
                    'data-open',
                    'hidden',
                    'inert',
                ],
                attributes: true,
                childList: true,
                subtree: true,
            });
            void setBed({
                gredica: targetBedName,
                'gredica-id': visit.field.raisedBedId,
                'gredica-kartica': null,
                polje: visit.field.positionIndex + 1,
                'polje-kartica': visit.tab,
            }).then(check, () => {
                if (!cancelled) {
                    setVisit(null);
                    setFailed(true);
                }
            });
        });

        return () => {
            cancelled = true;
            cancelAnimationFrame(start);
            observer.disconnect();
        };
    }, [onReached, setBed, targetBedName, targetGardenId, visit]);

    return { failed, open };
}
