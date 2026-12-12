import { Row } from '@gredice/ui/Row';
import { RaisedBedPhotoPreview } from '../../components/raised-beds/RaisedBedPhotoPreview';
import type { FarmScheduleRaisedBedPhotoPreview } from './scheduleData';

interface RaisedBedScheduleGroupHeaderProps {
    physicalId: string | null;
    photoPreview?: FarmScheduleRaisedBedPhotoPreview;
}

export function RaisedBedScheduleGroupHeader({
    physicalId,
    photoPreview,
}: RaisedBedScheduleGroupHeaderProps) {
    const label = physicalId ? `Gr ${physicalId}` : 'Gredica bez fizičkog ID-a';
    const preview = photoPreview ?? { images: [], photoCount: 0 };

    if (!preview.images.length) return null;
    return (
        <Row
            spacing={2}
            className="min-w-0 items-center p-2 text-sm font-semibold"
        >
            <RaisedBedPhotoPreview
                images={preview.images}
                label={label}
                photoCount={preview.photoCount}
            />
            Fotografije gredice · {preview.photoCount}
        </Row>
    );
}
