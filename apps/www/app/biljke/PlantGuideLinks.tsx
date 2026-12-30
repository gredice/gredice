import { getPublishedAdviceGuides } from '@gredice/storage';
import { pilotGuides, plantGuides } from '../../lib/plants/plantGuides';

export async function PlantGuideLinks({ plantSlug }: { plantSlug?: string }) {
    if (plantSlug && !pilotGuides.has(plantSlug)) return null;
    const guides = plantGuides(await getPublishedAdviceGuides(), plantSlug);
    if (!guides.length) return null;
    return (
        <nav
            className="flex flex-wrap gap-x-4 gap-y-2 text-sm"
            aria-label="Povezani vodiči"
        >
            {guides.map((guide) => (
                <a
                    className="underline underline-offset-4"
                    href={`/${guide.slug}`}
                    key={guide.slug}
                >
                    {guide.title}
                </a>
            ))}
        </nav>
    );
}
