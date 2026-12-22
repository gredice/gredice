'use client';
import type { BlockData } from '@gredice/client';
import { useQueryClient } from '@tanstack/react-query';
import { PublicGardenViewer } from '../viewers/PublicGardenViewer';
import type { GardenPhotoRequest } from './gardenPhotoRequest';

export default function GardenPhotoCaptureRenderer({
    request,
    onCapture,
    onError,
}: {
    request: GardenPhotoRequest;
    onCapture: (blob: Blob) => void;
    onError: (error: Error) => void;
}) {
    const client = useQueryClient();
    const localBlocks = request.renderOnlyPlants
        ? client.getQueryData<BlockData[]>(['blocks', 'local'])
        : undefined;
    return (
        <div
            aria-hidden="true"
            className="pointer-events-none fixed top-0 -z-50 overflow-hidden"
            data-private-photo-renderer
            style={{
                left: -20000,
                width: request.width,
                height: request.height,
            }}
        >
            <PublicGardenViewer
                key={request.key}
                garden={request.garden}
                renderOnlyBlockData={localBlocks}
                fixedTime={request.date}
                appBaseUrl={request.appBaseUrl}
                spriteBaseUrl={request.spriteBaseUrl}
                className="size-full"
                deferDetails={false}
                capture={{
                    renderOnlyPlants: request.renderOnlyPlants,
                    key: request.key,
                    onCapture,
                    onError,
                    dayNightCycleDisabled: request.dayNightCycleDisabled,
                    winterMode: request.winterMode,
                    output: {
                        contentType: 'image/png',
                        width: request.width,
                        height: request.height,
                        maxSizeBytes: 16 * 1024 * 1024,
                    },
                }}
            />
        </div>
    );
}
