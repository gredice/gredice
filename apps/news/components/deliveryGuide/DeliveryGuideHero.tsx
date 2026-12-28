import { Button } from '@gredice/ui/Button';
import { ArrowDown, Truck } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import route from '../../assets/DeliveryRoute.webp';
import harvest from '../../assets/DigitalGardenHarvest.webp';
import basket from '../../assets/VegetableBasketAndBed.webp';
import type { DeliveryGuideData } from '../../lib/deliveryGuide';
import { formatNewsDate, type NewsDetail } from '../../lib/news';

export const guideArtwork = {
    basket: {
        image: basket,
        alt: 'Košarica ubranog povrća uz gredicu u kojoj rastu rajčice i bosiljak',
        photoAlt: 'Podignute gredice pripremljene za sadnju na farmi Gredice',
        action: 'Usporedi mogućnosti',
    },
    price: {
        image: route,
        alt: 'Kamionet pun povrća na karti s označenim putem do adrese dostave',
        photoAlt: 'Mlada biljka niče iz tla u gredici',
        action: 'Pogledaj cijene dostave',
    },
    harvest: {
        image: harvest,
        alt: 'Digitalna gredica na zaslonu mobitela uz sanduk svježe ubranog povrća',
        photoAlt: 'Mlada rajčica uz potporanj u podignutoj gredici',
        action: 'Pogledaj korake',
    },
};

export function DeliveryGuideHero({
    entry,
    kind,
    target,
}: {
    entry: NewsDetail;
    kind: DeliveryGuideData['kind'];
    target: string;
}) {
    const artwork = guideArtwork[kind];
    return (
        <div className="grid items-center gap-6 pt-6 sm:pt-10 lg:grid-cols-2 lg:gap-10">
            <div className="flex flex-col gap-5">
                <div className="flex flex-wrap items-center gap-3 text-sm">
                    {entry.category && (
                        <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/70 bg-amber-100 px-3 py-1.5 font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                            <Truck aria-hidden className="size-4" />
                            {entry.category}
                        </span>
                    )}
                    <time
                        className="text-secondary-foreground"
                        dateTime={entry.publishedAt}
                    >
                        {formatNewsDate(entry.publishedAt)}
                    </time>
                </div>
                <Typography
                    level="h1"
                    className="text-3xl leading-tight sm:text-4xl xl:text-5xl"
                >
                    {entry.title}
                </Typography>
                {entry.excerpt && (
                    <Typography
                        level="body1"
                        secondary
                        className="max-w-xl text-pretty text-lg leading-relaxed"
                    >
                        {entry.excerpt}
                    </Typography>
                )}
                <Button
                    href={`#${target}`}
                    navigation="document"
                    color="brand"
                    size="lg"
                    className="self-start"
                    endDecorator={<ArrowDown aria-hidden className="size-4" />}
                >
                    {artwork.action}
                </Button>
            </div>
            <Image
                src={artwork.image}
                alt={artwork.alt}
                preload
                unoptimized
                className="mx-auto h-auto w-full max-w-md lg:max-w-xl"
            />
        </div>
    );
}
