import { Sprout } from '@gredice/ui/icons';
import Image from 'next/image';
import { PhotoHero } from '../../components/shared/PhotoHero';
import raisedBedImage from '../../public/assets/blocks/Raised_Bed.webp';
import { KnownPages } from '../../src/KnownPages';

export function FirstBedGuideHero() {
    return (
        <PhotoHero
            chipIcon={<Sprout aria-hidden />}
            chip="12 predloženih sadnji · 6 praznih polja"
            title={
                <>
                    Vodič za prvu gredicu,{' '}
                    <span className="block text-brand">korak po korak.</span>
                </>
            }
            description="Prati kratke zadatke iz uvodnog vodiča u aplikaciji i pretvori prijedlog sadnje u stvaran plan za svoju gredicu."
            secondaryAction={{
                href: KnownPages.RaisedBeds,
                label: 'Više o gredicama',
            }}
            photo={{
                src: 'https://myegtvromcktt2y7.public.blob.vercel-storage.com/plants/plant-growing-001-z0VGjFxT0SPRhiJdHFLMyA3hhz0uRd.jpg',
                alt: 'Održavana podignuta gredica s biljkama',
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
                title: 'Već imaš otvoren vrt?',
                description: 'Nastavi iz prikaza gredice izbliza u aplikaciji.',
            }}
        />
    );
}
