import { getRaisedBedDiaryEntriesFromOperations } from '@gredice/storage';
import { ImageGallery } from '@gredice/ui/ImageGallery';
import {
    getBedOperationDefinitions,
    getGardenBedOperations,
    type RaisedBedDetail,
} from '../../../../components/raised-beds/raisedBedDetailData';
import { recentRaisedBedImages } from '../../../../components/raised-beds/recentRaisedBedImages';

export async function RaisedBedGallery({
    raisedBed,
}: {
    raisedBed: RaisedBedDetail;
}) {
    const { id, accountId, gardenId } = raisedBed;
    const entries = await getRaisedBedDiaryEntriesFromOperations({
        raisedBedId: id,
        operations:
            accountId && gardenId
                ? getGardenBedOperations(accountId, gardenId, id)
                : Promise.resolve([]),
        definitions: getBedOperationDefinitions(),
    });
    const images = recentRaisedBedImages(entries, id);
    return images.length ? (
        <ImageGallery
            images={images}
            previewWidth={92}
            previewHeight={64}
            previewVariant="stacked"
        />
    ) : null;
}
