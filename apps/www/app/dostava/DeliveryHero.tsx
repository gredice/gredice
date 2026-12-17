import { Truck } from '@gredice/ui/icons';
import { PageHero } from '../../components/shared/PageHero';
import { PublicGardenIllustration } from '../../components/visuals/PublicGardenIllustration';
import { KnownPages } from '../../src/KnownPages';
import { DeliveryAvailabilityChecker } from './DeliveryAvailabilityChecker';

/** The page hero, with the address checker where other pages show a photo. */
export function DeliveryHero() {
    return (
        <PageHero
            chipIcon={<Truck aria-hidden />}
            chip="Dostava u Gradu Zagrebu: 0 €"
            title={
                <>
                    Dostava povrća{' '}
                    <span className="text-brand">
                        iz tvoje gredice na tvoju adresu.
                    </span>
                </>
            }
            description="Provjeri cijenu za svoju adresu. Termin dostave biraš kad naručiš berbu."
            secondaryAction={{
                href: KnownPages.DeliverySlots,
                label: 'Pogledaj dostupne termine',
            }}
        >
            <DeliveryAvailabilityChecker
                visual={
                    <PublicGardenIllustration
                        kind="delivery"
                        size={112}
                        loading="eager"
                        className="size-20 sm:size-28"
                    />
                }
            />
        </PageHero>
    );
}
