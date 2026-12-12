import type { EntityStandardized } from '@gredice/storage';
import {
    Check,
    FileInput,
    FileText,
    History,
    Info,
    Layers,
    ListTodo,
    Paperclip,
    Security,
    Sprout,
    Timer,
} from '@gredice/ui/icons';
import { Markdown } from '@gredice/ui/Markdown';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { HandbookDetailCard } from '../HandbookDetailCard';
import { handbookMarkdownClassName } from '../handbookMarkdown';
import { OperationProofRequirements } from '../schedule/OperationProofRequirements';
import {
    getScheduleOperationCompletionRequirements,
    hasVisibleScheduleOperationCompletionRequirements,
} from '../schedule/scheduleOperationRequirements';
import {
    formatMinutes,
    getOperationDurationMinutes,
} from '../schedule/scheduleShared';
import { formatAttributeLabel, formatAttributeValue } from './operationUtils';

interface OperationDetailsProps {
    operation: EntityStandardized;
}

interface FormattedAttribute {
    attributeName: string;
    formattedValue: string | null;
}

const attributeIconByName: Record<string, typeof Info> = {
    application: Layers,
    frequency: History,
    deliverable: Check,
    internal: Security,
    printLabel: FileInput,
    stage: Sprout,
};

function hasFormattedValue(
    attribute: FormattedAttribute,
): attribute is { attributeName: string; formattedValue: string } {
    return attribute.formattedValue !== null;
}

function getAttributeIcon(attributeName: string) {
    return attributeIconByName[attributeName] ?? Info;
}

export function OperationDetails({ operation }: OperationDetailsProps) {
    const durationMinutes = getOperationDurationMinutes(operation);
    const proofRequirements =
        getScheduleOperationCompletionRequirements(operation);
    const hasProofRequirements =
        hasVisibleScheduleOperationCompletionRequirements(proofRequirements);
    const attributes = Object.entries(operation.attributes ?? {})
        .filter(
            ([attributeName, attributeValue]) =>
                attributeName !== 'duration' &&
                attributeValue !== null &&
                attributeValue !== undefined,
        )
        .map(([attributeName, attributeValue]) => ({
            attributeName,
            formattedValue: formatAttributeValue(attributeValue, attributeName),
        }))
        .filter(hasFormattedValue);

    return (
        <Stack spacing={4}>
            <div className="grid gap-3 sm:grid-cols-2">
                <HandbookDetailCard title="Trajanje" icon={Timer}>
                    <Typography level="body2" className="text-foreground">
                        {durationMinutes > 0
                            ? formatMinutes(durationMinutes)
                            : 'Nije definirano'}
                    </Typography>
                </HandbookDetailCard>
                <HandbookDetailCard title="Dokaz završetka" icon={Paperclip}>
                    {hasProofRequirements ? (
                        <OperationProofRequirements
                            className="border-0 bg-transparent p-0 text-inherit dark:bg-transparent"
                            requirements={proofRequirements}
                            showTitle={false}
                        />
                    ) : (
                        <Typography level="body2" className="text-foreground">
                            Fotografija ni napomena nisu potrebne.
                        </Typography>
                    )}
                </HandbookDetailCard>
            </div>
            {operation.information?.instructions && (
                <HandbookDetailCard title="Upute" icon={ListTodo}>
                    <Markdown
                        className={`${handbookMarkdownClassName} prose-p:first:mt-0 prose-p:last:mb-0`}
                    >
                        {operation.information.instructions}
                    </Markdown>
                </HandbookDetailCard>
            )}
            {operation.information?.description && (
                <HandbookDetailCard title="Opis" icon={FileText}>
                    <Markdown
                        className={`${handbookMarkdownClassName} prose-p:first:mt-0 prose-p:last:mb-0`}
                    >
                        {operation.information.description}
                    </Markdown>
                </HandbookDetailCard>
            )}
            {attributes.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {attributes.map(({ attributeName, formattedValue }) => (
                        <HandbookDetailCard
                            key={`${operation.id}-${attributeName}`}
                            title={formatAttributeLabel(attributeName)}
                            icon={getAttributeIcon(attributeName)}
                        >
                            <Typography
                                level="body2"
                                className="text-foreground"
                            >
                                {formattedValue}
                            </Typography>
                        </HandbookDetailCard>
                    ))}
                </div>
            )}
        </Stack>
    );
}
