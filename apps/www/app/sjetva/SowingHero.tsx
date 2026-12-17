import { Mobile, Sprout } from '@gredice/ui/icons';
import { PhotoHero } from '../../components/shared/PhotoHero';
import { formatPrice } from '../../lib/formatPrice';
import { KnownPages } from '../../src/KnownPages';

export function SowingHero({
    minPlantPrice,
}: {
    minPlantPrice: number | null;
}) {
    return (
        <PhotoHero
            chipIcon={<Sprout aria-hidden />}
            chip={
                minPlantPrice === null
                    ? 'Sjetva se naplaćuje po naručenoj sadnji'
                    : `Jedna sadnja već od ${formatPrice(minPlantPrice)}`
            }
            title={
                <>
                    Sjetva biljaka,{' '}
                    <span className="text-brand">prvi korak prema berbi.</span>
                </>
            }
            description="Sve o naručivanju sjetve, cijeni i sezonskim pogodnostima."
            secondaryAction={{
                href: KnownPages.Plants,
                label: 'Pogledaj biljke',
            }}
            photo={{
                src: 'https://myegtvromcktt2y7.public.blob.vercel-storage.com/plants/plant-closeup-002-3mIj5S8iEa1qKDmhferRTomx0OZRMX.jpg',
                alt: 'Detalj biljke u podignutoj gredici',
            }}
            note={{
                visual: <Mobile className="size-7 text-brand" />,
                title: 'Sjetvu naručuješ u aplikaciji',
                description: 'Naš tim priprema zemlju i sije odabrane biljke.',
            }}
        />
    );
}
