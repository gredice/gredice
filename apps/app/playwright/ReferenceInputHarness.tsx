import type {
    SelectAttributeDefinition,
    SelectAttributeValue,
} from '@gredice/storage';
import { AttributeInput } from '../components/shared/attributes/AttributeInput';

const saved = {
    createdAt: new Date(0),
    updatedAt: new Date(0),
    isDeleted: false,
    order: null,
    entityTypeName: 'plant',
};
const companion: SelectAttributeDefinition = {
    ...saved,
    id: 1,
    category: 'information',
    name: 'companion',
    label: 'Dobar susjed',
    description: null,
    dataType: 'ref:plant',
    defaultValue: null,
    unit: null,
    multiple: false,
    required: false,
    display: false,
};

/** A link to another record. A new `value` is a page that was refreshed. */
export function ReferenceInputHarness({ value }: { value: string }) {
    const loaded: SelectAttributeValue = {
        ...saved,
        id: 1,
        attributeDefinitionId: companion.id,
        entityId: 7,
        value,
    };

    return (
        <AttributeInput
            entityType="plant"
            entityId={7}
            attributeDefinition={companion}
            attributeValue={loaded}
        />
    );
}
