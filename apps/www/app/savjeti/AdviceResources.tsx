import {
    GameCoinsIcon,
    GameDeliveryIcon,
    GamePlantDiseaseIcon,
    GamePlantPestIcon,
    GameSeedlingIcon,
    GameShovelIcon,
} from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import { KnownPages } from '../../src/KnownPages';
import { AdviceLink } from './AdviceLink';

const resources = {
    growing: [
        {
            href: KnownPages.Plants,
            title: 'Sve biljke i sorte',
            icon: GameSeedlingIcon,
        },
        {
            href: KnownPages.PlantDiseases,
            title: 'Bolesti biljaka',
            icon: GamePlantDiseaseIcon,
        },
        {
            href: KnownPages.PlantPests,
            title: 'Štetnici',
            icon: GamePlantPestIcon,
        },
    ],
    service: [
        {
            href: KnownPages.Sowing,
            title: 'Kako naručiti sjetvu',
            icon: GameShovelIcon,
        },
        {
            href: KnownPages.Pricing,
            title: 'Cijene sadnje i radnji',
            icon: GameCoinsIcon,
        },
        {
            href: KnownPages.Delivery,
            title: 'Dostava i preuzimanje',
            icon: GameDeliveryIcon,
        },
    ],
};

export function AdviceResources({ topic }: { topic: keyof typeof resources }) {
    return (
        <div
            className={cx(
                'grid overflow-hidden divide-y rounded-2xl border border-tertiary border-b-4 bg-card',
                topic === 'service' &&
                    'lg:grid-cols-3 lg:divide-x lg:divide-y-0',
            )}
        >
            {resources[topic].map(({ href, title, icon: Icon }) => (
                <AdviceLink key={href} href={href} title={title}>
                    <Icon aria-hidden className="size-12 shrink-0" />
                </AdviceLink>
            ))}
        </div>
    );
}
