import { Sprout } from '@gredice/ui/icons';
import { FarmPageHeader } from '../../../components/FarmPageHeader';
import { HomeButton } from '../../../components/HomeButton';
import { RaisedBedPhotoPreview } from '../../../components/raised-beds/RaisedBedPhotoPreview';

export function RaisedBedDetailHeader({
    bedLabel,
    imageUrls,
    count,
    backHref,
    backLabel,
    title,
}: {
    bedLabel: string;
    imageUrls: string[];
    count?: number;
    backHref: string;
    backLabel: string;
    title?: string;
}) {
    const images = imageUrls.map((src, index) => ({
        src,
        alt: `${bedLabel}, fotografija ${index + 1}`,
    }));
    const photoLabel = `Nedavne fotografije: ${bedLabel}`;
    return (
        <FarmPageHeader
            title={title ?? bedLabel}
            back={
                <HomeButton
                    href={backHref}
                    title={backLabel}
                    className="-ml-2"
                />
            }
            subtitle={
                count != null ? (
                    <span className="inline-flex items-center gap-1 font-medium text-green-900 dark:text-green-200">
                        <Sprout className="size-4" aria-hidden />
                        <span className="sr-only">Polja sa sadnjom</span>
                        {count}
                    </span>
                ) : undefined
            }
            actions={
                <section aria-label={photoLabel}>
                    <RaisedBedPhotoPreview
                        images={images}
                        label={photoLabel}
                        photoCount={images.length}
                    />
                </section>
            }
        />
    );
}
