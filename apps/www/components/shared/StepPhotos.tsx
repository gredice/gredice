import { cx } from '@gredice/ui/utils';
import Image from 'next/image';

/** A row of two square or three portrait field photos for a timeline step. */
export function StepPhotos({
    photos,
}: {
    photos: { src: string; alt: string }[];
}) {
    const portrait = photos.length > 2;

    return (
        <div
            className={cx(
                'grid gap-3',
                portrait ? 'grid-cols-3' : 'grid-cols-2',
            )}
        >
            {photos.map((photo) => (
                <div
                    key={photo.src}
                    className={cx(
                        'relative overflow-hidden rounded-xl bg-muted dark:bg-accent',
                        portrait ? 'aspect-[3/4]' : 'aspect-square',
                    )}
                >
                    <Image
                        src={photo.src}
                        alt={photo.alt}
                        fill
                        sizes={
                            portrait
                                ? '(min-width: 1024px) 180px, 30vw'
                                : '(min-width: 1024px) 270px, 45vw'
                        }
                        className="object-cover"
                    />
                </div>
            ))}
        </div>
    );
}
