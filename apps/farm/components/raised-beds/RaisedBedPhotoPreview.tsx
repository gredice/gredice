'use client';

import { ImageGallery } from '@gredice/ui/ImageGallery';

import { bedCountLabel } from './bedCountLabel';

const previewSize = 44;
const previewLimit = 3;

type RaisedBedPhotoPreviewImage = {
    src: string;
    alt: string;
};

interface RaisedBedPhotoPreviewProps {
    images: RaisedBedPhotoPreviewImage[];
    label: string;
    photoCount: number;
}

export function RaisedBedPhotoPreview({
    images,
    label,
    photoCount,
}: RaisedBedPhotoPreviewProps) {
    if (!images.length) {
        return (
            <span className="block max-w-24 text-right text-xs text-muted-foreground">
                Nema fotografija
            </span>
        );
    }
    const countLabel = bedCountLabel(photoCount, {
        one: 'fotografija',
        few: 'fotografije',
        other: 'fotografija',
    });
    return (
        <span
            className="relative block h-11 w-12 shrink-0 overflow-visible"
            title={`${label}: ${countLabel}`}
        >
            <ImageGallery
                images={images}
                previewWidth={previewSize}
                previewHeight={previewSize}
                previewVariant="stacked"
                previewLimitBeforeStack={previewLimit}
            />
        </span>
    );
}
