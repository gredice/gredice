import type {
    SelectSurveyQuestion,
    SelectSurveyVersion,
} from '@gredice/storage';
import { SubmitButton } from '../../../components/shared/SubmitButton';
import { publishSurveyVersionAction } from './actions';

type VersionGroup = {
    version: SelectSurveyVersion;
    questions: SelectSurveyQuestion[];
};

function versionChanges(
    { version, questions }: VersionGroup,
    active: VersionGroup,
) {
    const changes: string[] = [];
    const textFields = [
        'title',
        'description',
        'introTitle',
        'introDescription',
        'thankYouTitle',
        'thankYouDescription',
    ] as const;
    if (textFields.some((field) => version[field] !== active.version[field]))
        changes.push('Promjena teksta ankete');
    const previous = new Map(active.questions.map((q) => [q.key, q]));
    for (const q of questions) {
        const old = previous.get(q.key);
        previous.delete(q.key);
        if (!old) changes.push(`Dodano · ${q.title}`);
        else if (
            old.title !== q.title ||
            old.description !== q.description ||
            old.sortOrder !== q.sortOrder ||
            old.required !== q.required ||
            JSON.stringify(old.settings) !== JSON.stringify(q.settings) ||
            JSON.stringify(old.scoreMetadata) !==
                JSON.stringify(q.scoreMetadata)
        )
            changes.push(`Izmjena · ${q.title}`);
    }
    for (const old of previous.values())
        changes.push(`Uklonjeno · ${old.title}`);
    return changes;
}

export function SurveyPublishReview({
    active,
    version,
    questions,
}: VersionGroup & { active?: VersionGroup }) {
    const changes = active
        ? versionChanges({ version, questions }, active)
        : [];
    return (
        <details className="text-sm">
            <summary className="cursor-pointer">
                Objava v{version.versionNumber}
            </summary>
            <p className="py-2">
                {active
                    ? `Zamjenjuje v${active.version.versionNumber}. `
                    : 'Prva objava. '}
                {questions.length} pitanja ·{' '}
                {questions.filter((q) => q.required).length} obaveznih
            </p>
            {active && (
                <p className="mb-2 whitespace-pre-line">
                    {changes.join('\n') || 'Nema promjena sadržaja.'}
                </p>
            )}
            <p className="mb-2">
                Postojeće pozivnice zadržavaju svoju verziju.
            </p>
            <form action={publishSurveyVersionAction}>
                <input name="surveyId" type="hidden" value={version.surveyId} />
                <input name="versionId" type="hidden" value={version.id} />
                <SubmitButton pendingLabel="Objavljivanje…" size="xs">
                    Potvrdi objavu
                </SubmitButton>
            </form>
        </details>
    );
}
