import { sectionsComponentRegistry } from '../../../components/shared/sectionsComponentRegistry';
import { GuideNextSteps } from '../guides/GuideNextSteps';
import { GuideNote } from '../guides/GuideNote';
import { CompanionBasics } from './CompanionBasics';
import { CompanionExamples } from './CompanionExamples';
import { CompanionHero } from './CompanionHero';
import { CompanionRecommendations } from './CompanionRecommendations';

export const companionPlantingSections = {
    ...sectionsComponentRegistry,
    PageHeader: CompanionHero,
    TextBlock: CompanionBasics,
    Feature1: CompanionRecommendations,
    CalloutBlock: GuideNote,
    MarkdownBlock: CompanionExamples,
    CtaBand: GuideNextSteps,
};
