import { sectionsComponentRegistry } from '../../../components/shared/sectionsComponentRegistry';
import { CompanionBasics } from './CompanionBasics';
import { CompanionExamples } from './CompanionExamples';
import { CompanionHero } from './CompanionHero';
import { CompanionNextSteps } from './CompanionNextSteps';
import { CompanionNote } from './CompanionNote';
import { CompanionRecommendations } from './CompanionRecommendations';

export const companionPlantingSections = {
    ...sectionsComponentRegistry,
    PageHeader: CompanionHero,
    TextBlock: CompanionBasics,
    Feature1: CompanionRecommendations,
    CalloutBlock: CompanionNote,
    MarkdownBlock: CompanionExamples,
    CtaBand: CompanionNextSteps,
};
