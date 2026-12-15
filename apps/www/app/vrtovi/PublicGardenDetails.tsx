'use client';

import {
    clientPublic,
    getDirectoryEntities,
    type PublicGardensResponse,
} from '@gredice/client';
import { Button } from '@gredice/ui/Button';
import { Spinner } from '@gredice/ui/Spinner';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { PublicGardenExplorer } from './PublicGardenExplorer';
import { PublicGardenPreviewImage } from './PublicGardenPreviewImage';
import { PublicGardenStatsAccordion } from './PublicGardenStatsAccordion';
import { calculatePublicGardenStats } from './publicGardenFormatting';

export function PublicGardenDetails({
    garden,
    children,
}: {
    garden: Pick<
        PublicGardensResponse['items'][number],
        'id' | 'name' | 'previewImage' | 'previewImages'
    >;
    children: ReactNode;
}) {
    const [showScene, setShowScene] = useState(false);
    const [showStats, setShowStats] = useState(false);
    // Statistics need the stacks, but never start WebGL or visitor presence.
    // Share that request within this visit only, independent of profile caches.
    const scene = useQuery({
        queryKey: ['public-garden-details', garden.id],
        enabled: showScene || showStats,
        gcTime: 0,
        retry: false,
        queryFn: async ({ signal }) => {
            const response = await clientPublic().api.gardens[
                ':gardenId'
            ].public.$get(
                { param: { gardenId: garden.id.toString() } },
                {
                    init: {
                        cache: 'no-store',
                        signal: AbortSignal.any([
                            signal,
                            AbortSignal.timeout(15_000),
                        ]),
                    },
                },
            );
            if (!response.ok) throw new Error('Vrt trenutno nije dostupan.');
            return response.json();
        },
    });
    const blocks = useQuery({
        queryKey: ['public-garden-stat-blocks'],
        enabled: showStats && scene.isSuccess,
        queryFn: ({ signal }) =>
            getDirectoryEntities('/entities/block', { signal }),
        retry: false,
    });
    const stats =
        showStats && scene.isSuccess && blocks.isSuccess
            ? calculatePublicGardenStats(scene.data, blocks.data)
            : undefined;

    return (
        <>
            {showScene && scene.isSuccess ? (
                <PublicGardenExplorer
                    framed={false}
                    garden={scene.data}
                    size="card"
                />
            ) : (
                <div className="relative h-[min(58vh,620px)] min-h-[360px]">
                    {!scene.isError && (
                        <PublicGardenPreviewImage
                            className="h-full"
                            dayPreviewImageUrl={
                                garden.previewImages?.day?.url ??
                                garden.previewImage?.url
                            }
                            nightPreviewImageUrl={
                                garden.previewImages?.night?.url
                            }
                            gardenName={garden.name}
                            sizes="(min-width: 1280px) 1280px, 100vw"
                            priority
                        />
                    )}
                    <div className="absolute inset-x-0 bottom-6 flex justify-center">
                        {scene.isError ? (
                            <div
                                role="alert"
                                className="flex flex-col items-center gap-3"
                            >
                                <p>Vrt trenutno nije dostupan.</p>
                                <Button
                                    variant="outlined"
                                    onClick={() => void scene.refetch()}
                                >
                                    Pokušaj ponovno
                                </Button>
                            </div>
                        ) : showScene ? (
                            <div
                                role="status"
                                className="flex items-center gap-2 rounded-full bg-card px-4 py-2"
                            >
                                <Spinner
                                    loadingLabel="Učitavanje 3D vrta"
                                    aria-hidden
                                />
                                Učitavanje 3D vrta…
                            </div>
                        ) : (
                            <Button
                                variant="outlined"
                                className="bg-card"
                                onClick={() => setShowScene(true)}
                            >
                                Prikaži 3D vrt
                            </Button>
                        )}
                    </div>
                </div>
            )}
            <div className="border-t bg-card">
                {children}
                <PublicGardenStatsAccordion
                    onOpen={() => setShowStats(true)}
                    stats={stats}
                    fallback={
                        scene.isError || blocks.isError ? (
                            <Button
                                variant="outlined"
                                onClick={() =>
                                    void (
                                        scene.isError ? scene : blocks
                                    ).refetch()
                                }
                            >
                                Ponovno učitaj statistiku
                            </Button>
                        ) : (
                            <span role="status">Učitavanje statistike…</span>
                        )
                    }
                />
            </div>
        </>
    );
}
