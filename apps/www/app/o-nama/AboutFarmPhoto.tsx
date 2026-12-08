import { MapPin } from '@gredice/ui/icons';
import Image from 'next/image';

/** Field photo of the partner farm, for the dark team step. */
export function AboutFarmPhoto() {
    return (
        <div className="relative min-h-56 overflow-hidden rounded-xl sm:min-h-72">
            <Image
                src="https://myegtvromcktt2y7.public.blob.vercel-storage.com/raised-beds/raised-beds-field-002-ONlEvebgrNCwJOCZdFI2bEXDgjfShz.jpg"
                alt="Red podignutih gredica napunjenih tlom na OPG-u"
                fill
                sizes="(min-width: 1280px) 520px, (min-width: 1024px) 40vw, 100vw"
                className="object-cover"
            />
            {/* Brand fill: a plain chip would be light text on a light card here. */}
            <span
                className="landing-step-actor absolute top-3 left-3"
                data-highlighted
            >
                <MapPin aria-hidden />
                OPG Bosiljevo
            </span>
        </div>
    );
}
