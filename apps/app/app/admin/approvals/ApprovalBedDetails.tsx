'use client';

import { Button } from '@gredice/ui/Button';
import { ImageGallery } from '@gredice/ui/ImageGallery';
import { Camera } from '@gredice/ui/icons';
import { unstable_rethrow } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { getApprovalBedDetails } from './getApprovalBedDetails';

export function ApprovalBedDetails({
    raisedBedId,
    loadBedDetails,
    showId,
}: {
    raisedBedId: number;
    loadBedDetails: typeof getApprovalBedDetails;
    showId: boolean;
}) {
    const [expanded, setExpanded] = useState(false);
    const [details, setDetails] =
        useState<Awaited<ReturnType<typeof getApprovalBedDetails>>>();
    const [pending, startTransition] = useTransition();
    function load() {
        startTransition(async () => {
            try {
                setDetails(await loadBedDetails(raisedBedId));
            } catch (error) {
                unstable_rethrow(error);
                setDetails(null);
            }
        });
    }

    return (
        <div className="border-b px-3 py-1 sm:px-4">
            <Button
                variant="plain"
                size="sm"
                className="min-h-10"
                aria-expanded={expanded}
                startDecorator={
                    <Camera className="size-4" aria-hidden="true" />
                }
                onClick={() => {
                    if (!expanded && !details && !pending) load();
                    setExpanded(!expanded);
                }}
            >
                {expanded ? 'Sakrij detalje' : 'Detalji i fotografije'}
                {showId ? ` #${raisedBedId}` : ''}
            </Button>
            {expanded && (
                <div
                    className="grid min-w-0 gap-2 pb-2 text-sm"
                    aria-busy={pending}
                >
                    {pending ? (
                        'Učitavanje gredice…'
                    ) : details ? (
                        <>
                            <div className="flex flex-wrap gap-x-3 gap-y-1">
                                <strong className="break-words">
                                    {details.name}
                                </strong>
                                <span>{details.status}</span>
                                <span>{details.weeds}</span>
                            </div>
                            {details.images.length > 0 ? (
                                <ImageGallery
                                    images={details.images}
                                    previewWidth={104}
                                    previewHeight={72}
                                    previewVariant="carousel"
                                />
                            ) : (
                                'Nema fotografija gredice.'
                            )}
                        </>
                    ) : (
                        <div role="alert">
                            Nije moguće učitati gredicu.
                            <Button size="sm" variant="plain" onClick={load}>
                                Pokušaj ponovno
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
