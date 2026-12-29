import {
    type AdviceTopic,
    adviceLabel,
    adviceSections,
} from '@gredice/js/advice';
import { slugify } from '@gredice/js/slug';
import { getPublishedAdviceGuides } from '@gredice/storage';
import { GameJournalIcon } from '@gredice/ui/GameIcons';
import { Sprout } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { PlantOrSortImage } from '@gredice/ui/plants';
import Image from 'next/image';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import planner from '../../assets/PlantingPlanner.webp';
import { LandingSectionHeader } from '../../components/landing/LandingSectionHeader';
import { CtaBand } from '../../components/shared/CtaBand';
import { PageHero } from '../../components/shared/PageHero';
import { PublicBreadcrumbs } from '../../components/shared/seo/PublicBreadcrumbs';
import { calendarMonthNames } from '../../lib/plants/calendarActivities';
import { getPlantsData } from '../../lib/plants/getPlantsData';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { toPageAlias } from '../../src/pageAliases';
import {
    compareCataloguePlantNames,
    toPlantCatalogue,
} from '../biljke/plantCatalogue';
import { plantCalendarMonth, rankSowablePlants } from '../biljke/plantSeason';
import { AdviceLink } from './AdviceLink';
import { AdvicePlans } from './AdvicePlans';
import { AdviceResources } from './AdviceResources';
import { AdviceSeason } from './AdviceSeason';

const title = 'Savjeti za vrt i planovi sadnje';
const featuredPlants = ['salata', 'spinat', 'matovilac', 'cesnjak', 'rajcica'];

export const metadata = createPublicMetadata({
    title,
    description:
        'Provjeri što sijati ovog mjeseca, kako rasporediti biljke na maloj gredici i kako se brinuti o njima do berbe.',
    path: KnownPages.Advice,
});

export default async function AdvicePage() {
    // Recheck publication on each request, including withdrawals.
    await connection();
    const [guides, plants] = await Promise.all([
        getPublishedAdviceGuides(),
        getPlantsData(),
    ]);
    const month = plantCalendarMonth(new Date());
    const sowable = rankSowablePlants(
        toPlantCatalogue(plants, []),
        month,
        compareCataloguePlantNames,
    );
    const featured = featuredPlants.flatMap((slug) => {
        const plant = plants.find(
            ({ information }) => toPageAlias(information.name) === slug,
        );
        return plant ? [plant] : [];
    });
    // Current month first, then the rest of the year in calendar order.
    const distance = (guide: (typeof guides)[number]) =>
        ((guide.month ?? month) - month + 12) % 12;
    const byTopic = Map.groupBy(
        guides.toSorted((a, b) => distance(a) - distance(b)),
        (guide) => guide.topic,
    );
    const topics: Record<
        AdviceTopic,
        { eyebrow: string; content?: ReactNode }
    > = {
        season: {
            eyebrow: calendarMonthNames[month - 1],
            content: (
                <AdviceSeason month={month} plants={sowable.slice(0, 3)} />
            ),
        },
        plans: { eyebrow: 'Raspored biljaka', content: <AdvicePlans /> },
        growing: {
            eyebrow: 'Od sjetve do berbe',
            content: (
                <div className="grid items-center gap-6 lg:grid-cols-[3fr_2fr] lg:gap-10">
                    {featured.length > 0 && (
                        <nav
                            aria-label="Vodiči po biljkama"
                            className="flex flex-wrap justify-center gap-y-5 sm:justify-between"
                        >
                            {featured.map((plant) => (
                                <Link
                                    href={KnownPages.Plant(
                                        plant.information.name,
                                    )}
                                    prefetch={false}
                                    key={plant.id}
                                    className="group flex w-1/3 flex-col items-center gap-1 rounded-xl font-medium underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:w-24"
                                >
                                    <PlantOrSortImage
                                        plant={plant}
                                        width={96}
                                        height={96}
                                        alt=""
                                        className="size-20 object-contain motion-safe:transition-transform motion-safe:group-hover:-translate-y-1 sm:size-24"
                                    />
                                    {plant.information.name}
                                </Link>
                            ))}
                        </nav>
                    )}
                    <AdviceResources topic="growing" />
                </div>
            ),
        },
        service: {
            eyebrow: 'Sjetva, cijene i dostava',
            content: <AdviceResources topic="service" />,
        },
        stories: { eyebrow: 'Iskustva vrtlara' },
    };

    return (
        <>
            <PublicBreadcrumbs
                items={[
                    { label: 'Naslovnica', href: KnownPages.Landing },
                    { label: adviceLabel },
                ]}
            />
            <div className="mt-5 grid grid-cols-1 gap-14 sm:gap-20">
                <PageHero
                    chip="Vrtlarski vodič"
                    chipIcon={<Sprout aria-hidden />}
                    title={title}
                    description="Odaberi što ćeš sijati, isplaniraj raspored na gredici i provjeri kako njegovati biljke."
                    secondaryAction={{
                        href: '#planovi-za-malu-gredicu',
                        label: 'Planovi sadnje',
                    }}
                >
                    <Image
                        src={planner}
                        alt="Otvoreni planer s nacrtom sadnje i gredicom rajčice, salate i rotkvica"
                        preload
                        sizes="(min-width: 1280px) 640px, (min-width: 1024px) 54vw, (min-width: 640px) 448px, 100vw"
                        className="mx-auto h-auto w-full max-w-md lg:max-w-[40rem]"
                    />
                </PageHero>
                {adviceSections.map(({ topic, header }) => {
                    const { eyebrow, content } = topics[topic];
                    const articles = byTopic.get(topic);
                    if (!content && !articles) return null;
                    const id = slugify(header);
                    return (
                        <section
                            key={topic}
                            aria-labelledby={id}
                            className="grid min-w-0 grid-cols-1 gap-6"
                        >
                            <LandingSectionHeader
                                id={id}
                                className="[&_h2]:scroll-mt-28"
                                eyebrow={eyebrow}
                                title={header}
                            />
                            {content}
                            {articles && (
                                <ul className="divide-y">
                                    {articles.map(({ slug, title }) => (
                                        <li key={slug}>
                                            <AdviceLink
                                                href={`/${slug}`}
                                                title={title}
                                            >
                                                <GameJournalIcon
                                                    aria-hidden
                                                    className="size-10 shrink-0"
                                                />
                                            </AdviceLink>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    );
                })}
                <CtaBand
                    id="advice-cta"
                    title="Nemaš vlastiti vrt?"
                    description="Odaberi povrće za svoju gredicu na partnerskom OPG-u."
                    secondaryAction={{
                        href: KnownPages.RaisedBeds,
                        label: 'Kako do gredice',
                    }}
                />
            </div>
        </>
    );
}
