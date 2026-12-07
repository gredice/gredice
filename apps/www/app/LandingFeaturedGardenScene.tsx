'use client';

import { clientPublic } from '@gredice/client';
import { getGardenBaseUrl } from '@gredice/js/urls';
import { Button } from '@gredice/ui/Button';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { LandingGardenSceneBoundary } from './LandingGardenSceneBoundary';
import { LandingPublicGardenViewer } from './LandingPublicGardenViewer';
import type { LandingGarden } from './landingGardenCarousel';
import { PublicGardenPreviewImage } from './vrtovi/PublicGardenPreviewImage';

/** Only the displayed garden needs its full interactive scene. */
export function LandingFeaturedGardenScene({
    garden,
    canStart,
    onSceneSettled,
    prioritizePreview,
}: {
    garden: LandingGarden;
    canStart: boolean;
    onSceneSettled: () => void;
    prioritizePreview: boolean;
}) {
    const [previewSettled, setPreviewSettled] = useState(false);
    const [loadScene, setLoadScene] = useState(false);
    const [sceneReady, setSceneReady] = useState(false);
    const markPreviewSettled = useCallback(() => setPreviewSettled(true), []);
    const canSchedule =
        canStart && (garden.source === 'owned' || previewSettled);
    useEffect(() => {
        if (!canSchedule || loadScene) return;

        // Give the decoded preview a frame before starting 3D work.
        let cancelIdle: (() => void) | undefined;
        const frame = window.requestAnimationFrame(() => {
            const start = () => setLoadScene(true);
            if (typeof window.requestIdleCallback === 'function') {
                const idle = window.requestIdleCallback(start);
                cancelIdle = () => window.cancelIdleCallback(idle);
            } else {
                const timer = window.setTimeout(start, 200);
                cancelIdle = () => window.clearTimeout(timer);
            }
        });
        return () => {
            window.cancelAnimationFrame(frame);
            cancelIdle?.();
        };
    }, [canSchedule, loadScene]);

    const details = useQuery({
        queryKey: ['landing', 'public-garden', garden.garden.id],
        queryFn: async ({ signal }) => {
            const response = await clientPublic().api.gardens[
                ':gardenId'
            ].public.$get(
                { param: { gardenId: garden.garden.id.toString() } },
                {
                    init: {
                        signal: AbortSignal.any([
                            signal,
                            AbortSignal.timeout(10_000),
                        ]),
                    },
                },
            );
            if (!response.ok) throw new Error('Failed to load public garden.');
            return response.json();
        },
        enabled: garden.source === 'featured' && loadScene && canStart,
        staleTime: 60 * 1000,
        retry: 1,
    });
    const scene = garden.source === 'owned' ? garden.garden : details.data;

    useEffect(() => {
        if (sceneReady || details.isError) onSceneSettled();
    }, [sceneReady, details.isError, onSceneSettled]);

    return (
        <div className="relative size-full">
            {loadScene && scene ? (
                <LandingGardenSceneBoundary>
                    <LandingPublicGardenViewer
                        appBaseUrl={getGardenBaseUrl()}
                        className="size-full"
                        deferDetails
                        garden={scene}
                        noControls
                        noSound
                        onSceneReady={() => setSceneReady(true)}
                    />
                </LandingGardenSceneBoundary>
            ) : null}
            {!sceneReady && garden.source === 'featured' ? (
                <div className="pointer-events-none absolute inset-0">
                    <PublicGardenPreviewImage
                        className="h-full"
                        dayPreviewImageUrl={garden.dayPreviewImageUrl}
                        nightPreviewImageUrl={garden.nightPreviewImageUrl}
                        gardenName={garden.garden.name}
                        sizes="(min-width: 1280px) 1280px, 100vw"
                        priority={prioritizePreview}
                        onSettled={markPreviewSettled}
                    />
                </div>
            ) : null}
            {details.isError && garden.source === 'featured' ? (
                <div
                    role="status"
                    className="absolute inset-x-0 top-1/3 flex justify-center"
                >
                    <Button
                        type="button"
                        variant="outlined"
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={() => void details.refetch()}
                    >
                        Ponovno učitaj prikaz vrta
                    </Button>
                </div>
            ) : null}
        </div>
    );
}
