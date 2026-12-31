import type { CmsComponentRegistry } from '@gredice/ui/cms';
import { sectionsComponentRegistry } from '../../../components/shared/sectionsComponentRegistry';
import { KnownPages } from '../../../src/KnownPages';
import { companionPlantingSections } from '../companionPlanting/sections';
import { GuideHighlights } from './GuideHighlights';
import { GuideNextSteps } from './GuideNextSteps';
import { GuideNote } from './GuideNote';
import { HarvestHero } from './HarvestHero';
import { HarvestJourney } from './HarvestJourney';
import { ZagrebHero } from './ZagrebHero';

export const guideSections = new Map<string, CmsComponentRegistry>([
    [KnownPages.CompanionPlanting, companionPlantingSections],
    [
        KnownPages.DeliveryZagreb,
        {
            ...sectionsComponentRegistry,
            Heading1: ZagrebHero,
            MetricGrid: GuideHighlights,
            StepList: GuideHighlights,
            Feature1: GuideHighlights,
            CtaBand: GuideNextSteps,
        },
    ],
    [
        KnownPages.QualityHarvestSafety,
        {
            ...sectionsComponentRegistry,
            PageHeader: HarvestHero,
            TextBlock: HarvestJourney,
            Feature1: GuideHighlights,
            CalloutBlock: GuideNote,
            CtaBand: GuideNextSteps,
        },
    ],
]);
