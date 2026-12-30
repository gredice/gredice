import type {
    SelectAttributeDefinition,
    SelectAttributeDefinitionCategory,
    SelectAttributeValue,
} from '@gredice/storage';
import { Stack } from '@gredice/ui/Stack';
import { NoDataPlaceholder } from '../../../../../components/shared/placeholders/NoDataPlaceholder';
import { AttributeCategoryDefinitionItem } from './AttributeCategoryDefinitionItem';

export type AttributeTabsProps = {
    entity: {
        id: number;
        entityTypeName: string;
        attributes: SelectAttributeValue[];
    };
    category: SelectAttributeDefinitionCategory;
    attributeDefinitions: SelectAttributeDefinition[];
    /** The last import that changed each attribute, see `lastImportIds`. */
    importIds: Map<number, number>;
};

export function AttributeCategoryDetails({
    entity,
    category,
    attributeDefinitions,
    importIds,
}: AttributeTabsProps) {
    const categoryAttributes = attributeDefinitions.filter(
        (a) => a.category === category.name,
    );
    return (
        <Stack spacing={4}>
            {categoryAttributes.length === 0 && (
                <div className="pt-12 pb-8">
                    <NoDataPlaceholder>
                        Nema definiranih atributa u kategoriji {category.label}.
                    </NoDataPlaceholder>
                </div>
            )}
            {categoryAttributes.map((attributeDefinition) => {
                return (
                    <AttributeCategoryDefinitionItem
                        // A field keeps the text it was opened with, so one that
                        // an import changed opens again. Otherwise leaving it
                        // would save the old value over the new one.
                        key={`${attributeDefinition.id}-${importIds.get(attributeDefinition.id)}`}
                        entity={entity}
                        attributeDefinition={attributeDefinition}
                    />
                );
            })}
        </Stack>
    );
}
