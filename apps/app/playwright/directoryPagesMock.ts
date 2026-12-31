import { failedEntityImport } from '../app/admin/directories/(actions)/entityImportResult';
import { saveEntityInventory as saveStock } from '../app/admin/directories/(actions)/saveEntityInventory';

// The real header, without the sign-in dialog that brings server code along.
export { AdminPageHeader } from '../components/admin/navigation/AdminPageHeader';
export {
    getInventoryConfigByEntityTypeName,
    getInventoryItemsByConfig,
} from './stockCardMock';
export const AdminDirectoryBreadcrumbs = () => null;
export const RelatedKnowledge = () => null;
export const PlantRelationshipAuthoringPanel = () => null;
export const auth = async () => {};

const saved = {
    createdAt: new Date('2026-12-01T12:00:00Z'),
    updatedAt: new Date('2026-12-01T12:00:00Z'),
    isDeleted: false,
    order: null,
};
const plantType = {
    ...saved,
    id: 5,
    name: 'plant',
    label: 'Biljke',
    icon: 'Sprout',
    categoryId: 4,
    isRoot: true,
    inventorySourceAttributeDefinitionId: null,
};
const typeCategory = { ...saved, id: 4, name: 'garden', label: 'Vrt' };

function field(id: number, name: string, label: string, dataType = 'text') {
    return {
        ...saved,
        id,
        category: 'information',
        dataType,
        defaultValue: null,
        description: null,
        display: false,
        entityTypeName: 'plant',
        label,
        multiple: false,
        name,
        required: false,
        unit: null,
    };
}

const fields = [
    field(29, 'name', 'Ime'),
    field(30, 'height', 'Visina', 'number'),
    { ...field(31, 'color', 'Boja'), category: 'nestala' },
];
const categories = [
    { name: 'information', label: 'Informacije' },
    { name: 'attributes', label: 'Svojstva' },
    { name: 'stara', label: 'Stara', isDeleted: true },
].map((category, index) => ({
    ...saved,
    id: index + 1,
    entityTypeName: 'plant',
    ...category,
}));

const values = new Map([[29, 'Paradajz']]);
const revisions: object[] = [];

export const countEntitiesWithAttributeValue = async () => 12;
export const getAttributeDefinition = async (id: number) =>
    fields.find((definition) => definition.id === id);
export const getAttributeDefinitions = async () => fields;
export const getAttributeDefinitionCategories = async () => [...categories];
export const getEntitiesRaw = async () => [];
export const getRefEntities = async () =>
    ['Rajčica', 'Bosiljak', 'Kadulja'].map((label, index) => ({
        id: index + 1,
        label,
        state: 'published',
    }));
export const getEntityRevisions = async () => [...revisions];
export const getEntityTypeByName = async () => plantType;
export const getEntityTypeByNameWithCategory = async () => plantType;
export const getEntityTypeCategories = async () => [typeCategory];
export const getEntityTypeCategoryById = async () => typeCategory;
export const getEntityRaw = async () => ({
    ...saved,
    id: 7,
    entityTypeName: 'plant',
    entityType: plantType,
    state: 'draft',
    publishedAt: null,
    attributes: fields.flatMap((definition) => {
        const value = values.get(definition.id);
        return value === undefined
            ? []
            : {
                  ...saved,
                  id: definition.id,
                  attributeDefinition: definition,
                  attributeDefinitionId: definition.id,
                  entityId: 7,
                  entityTypeName: 'plant',
                  value,
              };
    }),
});

/**
 * Lists the call on the page, so a test can see what was really sent, and
 * takes as long as a slow connection, or `data-directory-delay` in ms.
 * `data-directory-fails` makes it fail.
 */
async function record(...call: unknown[]) {
    const { dataset } = document.documentElement;
    dataset.directoryCalls = JSON.stringify([
        ...JSON.parse(dataset.directoryCalls ?? '[]'),
        call,
    ]);
    await new Promise((resolve) =>
        setTimeout(resolve, Number(dataset.directoryDelay ?? 400)),
    );
    if (dataset.directoryFails) {
        throw new Error('The server refused the change.');
    }
}

/** `data-directory-refusal` is the message a refused move comes back with. */
export const upsertAttributeDefinition = async (values: object) => {
    await record('attribute', values);
    const { directoryRefusal } = document.documentElement.dataset;
    return { id: 32, message: directoryRefusal };
};
export const reorderAttributeDefinition = async () => {};
export const reorderAttributeDefinitionCategory = (
    _typeName: string,
    id: number,
) => record('moveAttributeCategory', id);
export const upsertAttributeDefinitionCategory = (values: object) =>
    record('attributeCategory', values);
export const createAttributeDefinitionCategoryFromForm = async (
    typeName: string,
    data: FormData,
) => {
    await record('createAttributeCategory', typeName, Object.fromEntries(data));
    const name = String(data.get('name'));
    const taken = categories.find((category) => category.name === name);
    if (taken) {
        return {
            success: false,
            message: `Naziv „${name}” već ima kategorija „${taken.label}”.`,
        };
    }

    categories.push({
        ...saved,
        id: categories.length + 1,
        entityTypeName: typeName,
        name,
        label: String(data.get('label')),
    });
    window.dispatchEvent(new Event('directory-saved'));
    return { success: true, message: null };
};
export const deleteAttributeDefinition = (typeName: string, id: number) =>
    record('deleteAttribute', typeName, id);

export const submitCreateForm = (data: FormData) =>
    record('createType', Object.fromEntries(data));
export const updateEntityTypeFromEditPage = (data: FormData) =>
    record('updateType', Object.fromEntries(data));
export const deleteEntityTypeFromEditPage = async () => {};
export const createEntityTypeCategoryFromForm = (data: FormData) =>
    record('createTypeCategory', Object.fromEntries(data));
export const updateEntityTypeCategoryFromForm = (id: number, data: FormData) =>
    record('updateTypeCategory', id, Object.fromEntries(data));
export const removeEntityTypeCategoryById = async () => {};

export const handleEntityDelete = (typeName: string, id: number) =>
    record('deleteRecord', typeName, id);
export const updateEntityStateAction = async () => ({ success: true });
export const getEntityIncomingLinksAction = async () => [
    { entities: [{}, {}] },
    { entities: [{}] },
];
export const handleValueDelete = async () => {};
export const handleValueSave = async (
    _typeName: string,
    _id: number,
    { name }: { name: string },
    _valueId: number | undefined,
    value: string | null,
) => {
    await record('value', name, value);
    return { success: true, message: null };
};
export const uploadAttributeImage = async () => ({ url: '' });
/** The real save on made-up stock, after noting what was typed in the card. */
export const saveEntityInventory: typeof saveStock = async (
    typeName,
    id,
    itemId,
    data,
) => {
    const {
        openedNotes: _notes,
        openedQuantity: _quantity,
        ...typed
    } = Object.fromEntries(data);
    await record('stock', typeName, id, typed);
    return saveStock(typeName, id, itemId, data);
};

/** Takes a name and nothing else, the way the real import names every field. */
export const importEntityData = async (
    typeName: string,
    id: number,
    data: FormData,
) => {
    const file = data.get('entityJson');
    const { name, ...others } =
        file instanceof File ? JSON.parse(await file.text()) : {};
    await record('import', typeName, id);
    if (typeof name !== 'string') {
        return {
            ...failedEntityImport,
            message: 'Ništa nije spremljeno. Ispravi ova polja:',
            problems: [{ name: 'name', message: 'mora biti tekst' }],
            skipped: Object.keys(others),
        };
    }

    values.set(29, name);
    const createdAt = new Date();
    revisions.unshift({
        id: revisions.length + 1,
        action: 'attributeValue.updated',
        attributeDefinitionId: 29,
        createdAt,
    });
    revisions.unshift({
        id: revisions.length + 1,
        action: 'entity.imported',
        attributeDefinitionId: null,
        createdAt,
    });
    window.dispatchEvent(new Event('directory-saved'));
    return {
        ...failedEntityImport,
        success: true,
        message: 'Uvoz je gotov.',
        saved: ['name'],
        skipped: Object.keys(others),
    };
};
