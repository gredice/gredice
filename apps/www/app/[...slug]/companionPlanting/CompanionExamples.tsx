import type { SectionData } from '@gredice/ui/cms';
import { ArrowRight } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { Markdown } from '@gredice/ui/Markdown';
import { Typography } from '@gredice/ui/Typography';
import { KnownPages } from '../../../src/KnownPages';
import { PlantBlockImage } from '../../blokovi/PlantBlockImage';

const plants = ['Rajčica', 'Bosiljak', 'Mrkva', 'Luk', 'Komorač'];

export function CompanionExamples({ markdown }: SectionData) {
    if (!markdown?.trim()) return null;

    return (
        <div className="grid items-start gap-8 py-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-16">
            <Markdown size="md">{markdown}</Markdown>
            <nav
                aria-label="Susjedi po biljkama"
                className="flex flex-col gap-4"
            >
                <Typography level="h4" component="h2">
                    Provjeri susjede
                </Typography>
                <ul className="m-0 list-none divide-y overflow-hidden rounded-2xl border border-tertiary border-b-4 bg-card p-0">
                    {plants.map((name) => (
                        <li key={name}>
                            <Link
                                href={`${KnownPages.Plant(name)}#biljni-susjedi`}
                                className="group flex items-center gap-4 px-4 py-2 font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                            >
                                <PlantBlockImage
                                    plantName={name}
                                    alt=""
                                    width={56}
                                    height={56}
                                />
                                <span className="flex-1 underline-offset-4 group-hover:underline">
                                    {name}
                                </span>
                                <ArrowRight aria-hidden className="size-4" />
                            </Link>
                        </li>
                    ))}
                </ul>
            </nav>
        </div>
    );
}
