import type { AdviceTopic } from '@gredice/js/advice';

export const pilotGuides = new Map([
    ['rajcica', 'novosti/zasto-zute-listovi-rajcice'],
    ['salata', 'novosti/salata-ide-u-cvijet'],
    ['spinat', 'novosti/rupe-na-listovima-povrca'],
    ['matovilac', 'novosti/rupe-na-listovima-povrca'],
    ['cesnjak', 'novosti/rupe-na-listovima-povrca'],
]);

type Guide = { slug: string; title: string; topic: AdviceTopic };

/** Only pass the public, canonical, indexable list from getPublishedAdviceGuides. */
export function plantGuides(guides: readonly Guide[], plantSlug?: string) {
    const symptom = plantSlug ? pilotGuides.get(plantSlug) : undefined;
    if (plantSlug && !symptom) return [];
    return guides.filter((guide) => {
        if (guide.slug === 'planovi-sadnje') return guide.topic === 'plans';
        if (plantSlug)
            return guide.slug === symptom && guide.topic === 'growing';
        return guide.topic === 'season' && guide.slug.startsWith('novosti/');
    });
}
