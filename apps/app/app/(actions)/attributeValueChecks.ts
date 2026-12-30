import {
    getEntitiesRaw,
    getEntityRaw,
    isPlantHealthAffectedPlantAttributeDefinition,
    isPlantHealthIssueEntityTypeName,
    plantHealthOperationIntentForAttributeDefinition,
    type SelectAttributeDefinition,
    sunflowerPackageEntityTypeName,
} from '@gredice/storage';
import {
    sunflowerPackageActivePricingError,
    sunflowerPackageAttributeValueError,
} from '../../src/entities/sunflowerPackageAdmin';

type PackagePricing = Parameters<typeof sunflowerPackageActivePricingError>[2];

function parseReferenceTargetId(value: string | null) {
    if (!value) {
        return null;
    }

    const parsed = Number.parseInt(value, 10);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Why a record cannot point to this other record, or `null` when it can. */
export async function referenceTargetProblem(
    attributeDefinition: SelectAttributeDefinition,
    entityId: number,
    value: string | null,
) {
    const targetId = parseReferenceTargetId(value);
    if (!attributeDefinition.dataType.startsWith('ref:') || !targetId) {
        return null;
    }

    const refTypeName = attributeDefinition.dataType.substring(4);
    if (
        refTypeName === attributeDefinition.entityTypeName &&
        targetId === entityId
    ) {
        return 'Zapis ne može biti povezan sam sa sobom.';
    }

    const target = await getEntityRaw(targetId);
    if (target?.entityTypeName !== refTypeName) {
        return 'Odabrani povezani zapis nije pronađen.';
    }

    const isPlantHealthReference =
        isPlantHealthIssueEntityTypeName(attributeDefinition.entityTypeName) &&
        (isPlantHealthAffectedPlantAttributeDefinition(attributeDefinition) ||
            plantHealthOperationIntentForAttributeDefinition(
                attributeDefinition,
            ));
    return isPlantHealthReference && target.state !== 'published'
        ? 'Povezane biljke i radnje na bolestima i štetnicima moraju biti objavljene.'
        : null;
}

/** Why a sunflower package cannot get this value, or `null` when it can. */
export async function sunflowerPackageValueProblem(
    attributeDefinition: SelectAttributeDefinition,
    value: string | null,
    entity: Awaited<ReturnType<typeof getEntityRaw>>,
    /** The package after the save, when several values change at once. */
    nextPackage: PackagePricing | undefined = entity,
) {
    const valueError = sunflowerPackageAttributeValueError(
        attributeDefinition,
        value,
    );
    if (
        valueError ||
        attributeDefinition.entityTypeName !== sunflowerPackageEntityTypeName
    ) {
        return valueError;
    }

    const pricingError = nextPackage
        ? sunflowerPackageActivePricingError(
              attributeDefinition,
              value,
              nextPackage,
          )
        : null;
    if (
        pricingError ||
        attributeDefinition.category !== 'presentation' ||
        attributeDefinition.name !== 'code' ||
        !value
    ) {
        return pricingError;
    }

    const currentCode = entity?.attributes
        .find(
            (attribute) =>
                attribute.attributeDefinitionId === attributeDefinition.id,
        )
        ?.value?.trim();
    if (entity?.state === 'published' && currentCode && currentCode !== value) {
        return 'Kod objavljenog paketa je stabilan jer povezuje checkout i evidenciju kupnje. Za promjenu koda prvo izradite novi paket.';
    }

    const packageEntities = await getEntitiesRaw(
        sunflowerPackageEntityTypeName,
    );
    const duplicateCode = packageEntities.some(
        (packageEntity) =>
            packageEntity.id !== entity?.id &&
            packageEntity.attributes.some(
                (attribute) =>
                    attribute.attributeDefinitionId ===
                        attributeDefinition.id &&
                    attribute.value?.trim() === value,
            ),
    );
    return duplicateCode ? `Kod paketa „${value}” već postoji.` : null;
}
