import { Book, MapPin, Navigate } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { Suspense } from 'react';
import { RaisedBedScheduleGroupHeaderWithPhotos } from './RaisedBedScheduleGroupHeaderWithPhotos';
import type { FarmScheduleRaisedBedPhotoPreview } from './scheduleData';
import type { RaisedBedScheduleGroup } from './scheduleShared';

export function FarmScheduleTaskLinks({
    group,
    raisedBedId,
    positions,
    guidanceHref,
    photos,
    plantingId,
    sortId,
}: {
    group?: RaisedBedScheduleGroup;
    raisedBedId?: number | null;
    positions: number[];
    guidanceHref?: string;
    photos: Promise<Map<number, FarmScheduleRaisedBedPhotoPreview>>;
    plantingId?: number | null;
    sortId?: number | null;
}) {
    const params = new URLSearchParams();
    if (positions.length) params.set('fields', positions.join(','));
    if (plantingId) params.set('plantingId', String(plantingId));
    if (sortId) params.set('sortId', String(sortId));
    const linkClass =
        'flex min-h-12 items-center gap-2 px-3 text-sm font-semibold hover:bg-muted focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ring [overflow-wrap:anywhere]';
    return (
        <div className="farm-list my-3 empty:hidden">
            {raisedBedId && group && (
                <Link
                    className={linkClass}
                    href={`/raised-beds/${raisedBedId}?${params}`}
                >
                    <MapPin className="size-4 text-primary" aria-hidden />
                    Gredica {group.physicalId ?? raisedBedId}
                    <Navigate className="ml-auto size-4" aria-hidden />
                </Link>
            )}
            {guidanceHref && (
                <Link className={linkClass} href={guidanceHref}>
                    <Book className="size-4 text-primary" aria-hidden />
                    Upute za radnju
                    <Navigate className="ml-auto size-4" aria-hidden />
                </Link>
            )}
            {group && (
                <Suspense fallback={null}>
                    <RaisedBedScheduleGroupHeaderWithPhotos
                        physicalId={group.physicalId}
                        raisedBeds={group.raisedBeds}
                        raisedBedPhotoPreviewByIdPromise={photos}
                    />
                </Suspense>
            )}
        </div>
    );
}
