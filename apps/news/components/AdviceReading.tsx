import {
    type AdviceTopic,
    adjacentMonths,
    adviceLabel,
    adviceMonth,
} from '@gredice/js/advice';
import { getPublishedAdviceGuides } from '@gredice/storage';
import { PublicPagePaths } from '@gredice/ui/PublicChrome';
import { cx } from '@gredice/ui/utils';
import { connection } from 'next/server';

export async function AdviceReading({
    topic,
    tags,
    className,
}: {
    topic: AdviceTopic;
    tags: string[];
    className?: string;
}) {
    const links: { href: string; label: string }[] = [];
    if (topic === 'season') {
        // Adjacent articles and plans can be published or withdrawn independently.
        await connection();
        const guides = await getPublishedAdviceGuides();
        const month = adviceMonth(tags);
        if (month) {
            for (const adjacent of adjacentMonths(month)) {
                const guide = guides.find((guide) => guide.month === adjacent);
                if (guide)
                    links.push({ href: `/${guide.slug}`, label: guide.title });
            }
            links.push({
                href: `${PublicPagePaths.Plants}?mjesec=${month}`,
                label: 'Biljke za ovaj mjesec',
            });
        }
        for (const guide of guides.filter((guide) => guide.topic === 'plans')) {
            links.push({ href: `/${guide.slug}`, label: guide.title });
        }
    }
    if (topic === 'season' || topic === 'plans') {
        links.push({
            href: `${PublicPagePaths.Plants}?pregled=kalendar`,
            label: 'Sjetva i berba po mjesecima',
        });
    }
    if (topic === 'service') {
        links.push({
            href: PublicPagePaths.Pricing,
            label: 'Cijene sadnje i radnji',
        });
    } else {
        links.push({
            href: PublicPagePaths.CompanionPlanting,
            label: 'Biljni susjedi',
        });
    }
    links.push(
        {
            href: PublicPagePaths.FirstRaisedBedGuide,
            label: 'Vodič za prvu gredicu',
        },
        { href: PublicPagePaths.Advice, label: adviceLabel },
    );

    return (
        <nav
            aria-label="Povezani vodiči"
            className={cx(
                'mx-auto w-full max-w-4xl px-4 pb-10 sm:px-6 lg:px-8',
                className,
            )}
        >
            <h2 className="text-xl font-semibold">Pročitaj i ovo</h2>
            <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
                {links.map(({ href, label }) => (
                    <li key={href}>
                        <a className="underline underline-offset-4" href={href}>
                            {label}
                        </a>
                    </li>
                ))}
            </ul>
        </nav>
    );
}
