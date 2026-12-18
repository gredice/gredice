import {
    type AdviceTopic,
    adviceLabel,
    adviceSections,
} from '@gredice/js/advice';
import { getPublishedAdviceGuides } from '@gredice/storage';
import { type SectionData, SectionsView } from '@gredice/ui/cms';
import {
    GameCalendarIcon,
    GameCoinsIcon,
    GameDeliveryIcon,
    GameGardenPlanIcon,
    GameJournalIcon,
    GamePlantDiseaseIcon,
    GamePlantPestIcon,
    GameRaisedBedSimpleIcon,
    GameSeedlingIcon,
    GameSeedPacketIcon,
    GameShovelIcon,
} from '@gredice/ui/GameIcons';
import { ArrowRight } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { PageHeader } from '@gredice/ui/PageHeader';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { connection } from 'next/server';
import { CtaBand } from '../../components/shared/CtaBand';
import { sectionsComponentRegistry } from '../../components/shared/sectionsComponentRegistry';
import { PublicBreadcrumbs } from '../../components/shared/seo/PublicBreadcrumbs';
import { PublicGardenIllustration } from '../../components/visuals/PublicGardenIllustration';
import { calendarMonthLocativeNames } from '../../lib/plants/calendarActivities';
import { getPlantsData } from '../../lib/plants/getPlantsData';
import { getRegionalCalendarData } from '../../lib/plants/getRegionalCalendarData';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { plantArchivePath } from '../biljke/plantArchivePath';
import {
    compareCataloguePlantNames,
    toPlantCatalogue,
} from '../biljke/plantCatalogue';
import { rankSowablePlants } from '../biljke/plantSeason';

const title = 'Savjeti za vrt i planovi sadnje';

export const metadata = createPublicMetadata({
    title,
    description:
        'Provjeri što sijati ovog mjeseca, kako rasporediti biljke na maloj gredici i kako se brinuti o njima do berbe.',
    path: KnownPages.Advice,
});

type Resource = {
    href: string;
    title: string;
    description?: string;
    icon: typeof GameJournalIcon;
};

function adviceCard({
    href,
    title,
    description,
    icon: Icon,
}: Resource): SectionData {
    const className =
        'group flex flex-1 items-center gap-4 rounded-lg -m-5 p-5 hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
    const content = (
        <>
            <Icon aria-hidden className="size-12 shrink-0" />
            <span className="flex-1">
                <span className="font-semibold group-hover:underline underline-offset-4">
                    {title}
                </span>
                {description && (
                    <span className="mt-1 block text-sm text-muted-foreground">
                        {description}
                    </span>
                )}
            </span>
            <ArrowRight aria-hidden className="size-4 shrink-0" />
        </>
    );
    return {
        id: href,
        description: href.startsWith(`${KnownPages.News}/`) ? (
            <a href={href} className={className}>
                {content}
            </a>
        ) : (
            <Link href={href} className={className}>
                {content}
            </Link>
        ),
    };
}

export default async function AdvicePage() {
    // Recheck publication and calendar readiness on each request, including withdrawals.
    await connection();
    const [guides, plants, calendar] = await Promise.all([
        getPublishedAdviceGuides(),
        getPlantsData(),
        getRegionalCalendarData(),
    ]);
    const month = Number(
        new Intl.DateTimeFormat('en', {
            timeZone: 'Europe/Zagreb',
            month: 'numeric',
        }).format(new Date()),
    );
    const season: Resource[] = [];
    const sowable = rankSowablePlants(
        toPlantCatalogue(plants, []),
        month,
        compareCataloguePlantNames,
    );
    if (sowable.length) {
        season.push({
            href: plantArchivePath({ month, search: '', view: 'popis' }),
            title: `Izbor biljaka u ${calendarMonthLocativeNames[month - 1]}`,
            description: sowable
                .slice(0, 3)
                .map((plant) => plant.information.name)
                .join(' · '),
            icon: GameSeedPacketIcon,
        });
    }
    season.push({
        href: plantArchivePath({ search: '', view: 'kalendar' }),
        title: 'Sjetva i berba po mjesecima',
        description: 'Usporedi termine za različite biljke.',
        icon: GameCalendarIcon,
    });
    if (calendar.ready) {
        season.push({
            href: KnownPages.SowingCalendar,
            title: 'Kalendar sjetve za kontinentalnu Hrvatsku',
            icon: GameSeedlingIcon,
        });
    }
    const resources: Record<AdviceTopic, Resource[]> = {
        season,
        plans: [
            {
                href: KnownPages.FirstRaisedBedGuide,
                title: 'Vodič za prvu gredicu',
                description:
                    'Složi plan sadnje u aplikaciji i popuni slobodna polja.',
                icon: GameRaisedBedSimpleIcon,
            },
            {
                href: KnownPages.CompanionPlanting,
                title: 'Biljni susjedi',
                description:
                    'Provjeri koje biljke možeš posaditi jednu uz drugu.',
                icon: GameGardenPlanIcon,
            },
        ],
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
        stories: [],
    };
    // Current month first, then the rest of the year in calendar order.
    const distance = (guide: (typeof guides)[number]) =>
        ((guide.month ?? month) - month + 12) % 12;
    for (const guide of guides.toSorted((a, b) => distance(a) - distance(b))) {
        resources[guide.topic].push({
            href: `/${guide.slug}`,
            title: guide.title,
            icon: GameJournalIcon,
        });
    }
    const crops = (
        <div className="flex flex-wrap gap-3">
            {calendar.crops.map((crop) => (
                <Link
                    href={KnownPages.Plant(crop.slug)}
                    key={crop.slug}
                    className="flex items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-4 text-sm font-medium hover:bg-accent"
                >
                    <PlantOrSortImage
                        plant={crop}
                        width={36}
                        height={36}
                        alt=""
                        className="size-9 rounded-full object-cover"
                    />
                    {crop.name}
                </Link>
            ))}
        </div>
    );
    const sections = adviceSections
        .filter(({ topic }) => resources[topic].length)
        .map(({ topic, header }) => ({
            component: 'CardGrid',
            header,
            description:
                topic === 'growing' && calendar.crops.length
                    ? crops
                    : undefined,
            features: resources[topic].map(adviceCard),
        }));
    return (
        <>
            <PublicBreadcrumbs
                items={[
                    { label: 'Naslovnica', href: KnownPages.Landing },
                    { label: adviceLabel },
                ]}
            />
            <div className="mt-5">
                <PageHeader
                    header={title}
                    subHeader="Odaberi što ćeš sijati, isplaniraj raspored na gredici i provjeri kako njegovati biljke."
                >
                    <PublicGardenIllustration
                        kind="care"
                        loading="eager"
                        className="hidden justify-self-center md:block"
                    />
                </PageHeader>
            </div>
            <SectionsView
                renderMode="fullWidth"
                componentsRegistry={sectionsComponentRegistry}
                sectionsData={sections}
            />
            <CtaBand
                id="advice-cta"
                title="Nemaš vlastiti vrt?"
                description="Odaberi povrće za svoju gredicu na partnerskom OPG-u."
                secondaryAction={{
                    href: KnownPages.RaisedBeds,
                    label: 'Kako do gredice',
                }}
            />
        </>
    );
}
