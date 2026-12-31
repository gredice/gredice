'use server';

import {
    getAttributeDefinitions,
    getEntityRaw,
    importEntityAttributeValues,
    OperationTargetConflictError,
    type SelectAttributeDefinition,
} from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { auth } from '../../../../lib/auth/auth';
import { revalidatePublicDirectoryPagesForEntityType } from '../../../../lib/revalidation/publicDirectoryPages';
import { KnownPages } from '../../../../src/KnownPages';
import {
    referenceTargetProblem,
    sunflowerPackageValueProblem,
} from '../../../(actions)/attributeValueChecks';
import { type EntityImportField, planEntityImport } from './entityImportPlan';
import {
    type EntityImportResult,
    failedEntityImport,
} from './entityImportResult';

function parseImportFile(text: string): object | null {
    try {
        const data: unknown = JSON.parse(text);
        return typeof data === 'object' && !Array.isArray(data) ? data : null;
    } catch {
        return null;
    }
}

function nothingSaved(reason: string, details?: Partial<EntityImportResult>) {
    return {
        ...failedEntityImport,
        message: `Ništa nije spremljeno. ${reason}`,
        ...details,
    };
}

/** The rules of the field editor, checked for every value that changes. */
async function changedValueProblems(
    entity: NonNullable<Awaited<ReturnType<typeof getEntityRaw>>>,
    fields: EntityImportField<SelectAttributeDefinition>[],
) {
    // Prices of a package only fit together once all of them are changed.
    const importedIds = new Set(fields.map(({ definition }) => definition.id));
    const nextEntity = {
        attributes: [
            ...entity.attributes.filter(
                (attribute) =>
                    !importedIds.has(attribute.attributeDefinitionId),
            ),
            ...fields.flatMap(({ definition, values }) =>
                values.map((value) => ({
                    attributeDefinition: definition,
                    value,
                })),
            ),
        ],
    };

    const problems: EntityImportResult['problems'] = [];
    for (const { definition, name, newValues } of fields) {
        for (const value of newValues) {
            const message =
                (await sunflowerPackageValueProblem(
                    definition,
                    value,
                    entity,
                    nextEntity,
                )) ??
                (await referenceTargetProblem(definition, entity.id, value));
            if (message) {
                problems.push({
                    name: definition.multiple ? `${name} (${value})` : name,
                    message,
                });
            }
        }
    }
    return problems;
}

/**
 * Fills a record from a JSON file of `{ fieldName: value }`. Every value is
 * checked before the first one is saved, and all of them are saved or none.
 */
export async function importEntityData(
    entityType: string,
    entityId: number,
    formData: FormData,
): Promise<EntityImportResult> {
    const { userId, user } = await auth(['admin']);

    const file = formData.get('entityJson');
    if (!file || typeof file === 'string') {
        return nothingSaved('Odaberi JSON datoteku.');
    }
    const data = parseImportFile(await file.text());
    if (!data) {
        return nothingSaved(
            'Datoteka mora biti JSON objekt s poljima, npr. {"name": "Rajčica"}.',
        );
    }

    const [entity, definitions] = await Promise.all([
        getEntityRaw(entityId),
        getAttributeDefinitions(entityType),
    ]);
    if (entity?.entityTypeName !== entityType) {
        return nothingSaved(
            'Zapis nije pronađen. Osvježi stranicu i pokušaj ponovno.',
        );
    }

    const plan = planEntityImport(data, definitions, entity.attributes);
    const { fields, skipped } = plan;
    const problems = [
        ...plan.problems,
        ...(await changedValueProblems(entity, fields)),
    ];
    if (problems.length > 0) {
        return nothingSaved('Ispravi ova polja i uvezi datoteku ponovno:', {
            problems,
            skipped,
        });
    }
    if (fields.length === 0) {
        return nothingSaved(
            'U datoteci nema nijednog polja ovog tipa zapisa.',
            { skipped },
        );
    }

    try {
        const changedIds = await importEntityAttributeValues(
            {
                entityId,
                entityTypeName: entityType,
                attributes: fields.map(({ definition, values }) => ({
                    attributeDefinitionId: definition.id,
                    values,
                })),
            },
            { id: userId, name: user.userName },
        );
        const saved = fields
            .filter(({ definition }) => changedIds.includes(definition.id))
            .map(({ name }) => name);
        const unchanged = fields
            .map(({ name }) => name)
            .filter((name) => !saved.includes(name));
        if (saved.length === 0) {
            return nothingSaved('Zapis već ima vrijednosti iz datoteke.', {
                success: true,
                unchanged,
                skipped,
            });
        }

        revalidatePath(KnownPages.DirectoryEntity(entityType, entityId));
        revalidatePath(KnownPages.DirectoryEntityType(entityType));
        await revalidatePublicDirectoryPagesForEntityType(
            entityType,
            'entity.import',
        );
        return {
            ...failedEntityImport,
            success: true,
            message: 'Uvoz je gotov.',
            saved,
            unchanged,
            skipped,
        };
    } catch (error) {
        if (error instanceof OperationTargetConflictError) {
            return nothingSaved(error.message, { skipped });
        }
        // Storage throws it only for plant spacings that do not fit together.
        if (error instanceof RangeError) {
            return nothingSaved(
                'Razmaci sjetve nisu ispravni. Provjeri polja seedingDistance, seedingDistanceMin i seedingDistanceMax.',
                { skipped },
            );
        }
        // The text of a failed query would put the file into the logs.
        console.error('Entity import failed', {
            entityId,
            entityType,
            errorName: error instanceof Error ? error.name : typeof error,
        });
        return {
            ...failedEntityImport,
            message:
                'Uvoz nije uspio. Osvježi stranicu i provjeri zapis prije novog pokušaja.',
        };
    }
}
