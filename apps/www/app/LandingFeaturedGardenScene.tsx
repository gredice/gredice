'use client';

import { clientPublic } from '@gredice/client';
import { getGardenBaseUrl } from '@gredice/js/urls';
import { Button } from '@gredice/ui/Button';
import { Spinner } from '@gredice/ui/Spinner';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { LandingGardenSceneBoundary } from './LandingGardenSceneBoundary';
import { LandingPublicGardenViewer } from './LandingPublicGardenViewer';
import type { LandingGarden } from './landingGardenCarousel';
import { PublicGardenPreviewImage } from './vrtovi/PublicGardenPreviewImage';

/** Only the displayed garden needs its full interactive scene. */
export function LandingFeaturedGardenScene({
    garden,
    canStart,
    onSceneSettled,
    onRequestScene,
    prioritizePreview,
}: {
    garden: LandingGarden;
    canStart: boolean;
    onSceneSettled: () => void;
    onRequestScene: () => void;
    prioritizePreview: boolean;
}) {
    const [requested, setRequested] = useState(false);
    const [sceneReady, setSceneReady] = useState(false);
    const loadScene = requested || (garden.source === 'owned' && canStart);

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
                        onSettled={onSceneSettled}
                    />
                </div>
            ) : null}
            {garden.source === 'featured' && !requested && (
                <div className="absolute inset-x-0 top-1/3 flex justify-center">
                    <Button
                        type="button"
                        variant="outlined"
                        className="bg-card"
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={() => {
                            onRequestScene();
                            setRequested(true);
                        }}
                    >
                        Prikaži 3D vrt
                    </Button>
                </div>
            )}
            {garden.source === 'featured' &&
                requested &&
                !sceneReady &&
                !details.isError && (
                    <div
                        role="status"
                        className="pointer-events-none absolute inset-x-0 top-1/3 flex justify-center"
                    >
                        <span className="inline-flex items-center gap-2 rounded-full bg-card px-3 py-1">
                            <Spinner
                                loadingLabel="Učitavanje 3D vrta"
                                aria-hidden
                            />
                            Učitavanje 3D vrta…
                        </span>
                    </div>
                )}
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
