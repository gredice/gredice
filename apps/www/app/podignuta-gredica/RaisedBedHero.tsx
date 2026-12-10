import { Ruler } from '@gredice/ui/icons';
import Image from 'next/image';
import { PhotoHero } from '../../components/shared/PhotoHero';
import raisedBedImage from '../../public/assets/blocks/Raised_Bed.webp';
import { KnownPages } from '../../src/KnownPages';

export function RaisedBedHero() {
    return (
        <PhotoHero
            chipIcon={<Ruler aria-hidden />}
            chip="2 × 1 m · 18 polja · samo tvoja"
            title={
                <>
                    Podignuta gredica{' '}
                    <span className="text-brand">
                        od 2&nbsp;m², samo tvoja.
                    </span>
                </>
            }
            description="Tvoj prostor za uzgoj na partnerskom OPG-u, od pripreme tla do dostave ubranih plodova."
            secondaryAction={{
                href: KnownPages.Pricing,
                label: 'Pogledaj cjenik',
            }}
            photo={{
                src: 'https://myegtvromcktt2y7.public.blob.vercel-storage.com/raised-beds/raised-beds-field-001-3BHUG42MQeRFFVQuvYh5FJSLk6lPGM.jpg',
                alt: 'Drvene podignute gredice s brojčanim oznakama, napunjene tlom',
            }}
            note={{
                visual: (
                    <Image
                        src={raisedBedImage}
                        alt=""
                        loading="eager"
                        sizes="48px"
                        className="size-12 object-contain"
                    />
                ),
                title: 'Svaka gredica ima svoj kod',
                description:
                    'Vidiš ga u aplikaciji i na fotografijama s terena.',
            }}
        />
    );
}
