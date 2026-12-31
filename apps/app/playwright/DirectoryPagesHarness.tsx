import { type ReactNode, useEffect, useState } from 'react';
import EntityDetailsPage from '../app/admin/directories/[entityType]/[entityId]/page';
import AttributeDefinitionPage from '../app/admin/directories/[entityType]/attribute-definitions/[id]/page';
import AttributeDefinitionCategoryPage from '../app/admin/directories/[entityType]/attribute-definitions/categories/[id]/page';
import EditEntityTypePage from '../app/admin/directories/[entityType]/edit/page';
import EditEntityTypeCategoryPage from '../app/admin/directories/categories/[categoryId]/edit/page';
import CreateEntityTypeCategoryPage from '../app/admin/directories/categories/create/page';
import CreateEntityTypePage from '../app/admin/directories/entity-types/create/page';
import { CreateAttributeDefinitionButton } from '../components/admin/buttons/CreateAttributeDefinitionButton';
import { CreateAttributeDefinitionCategoryButton } from '../components/admin/buttons/CreateAttributeDefinitionCategoryButton';
import { AttributeDefinitionsList } from '../components/admin/directories/AttributeDefinitionsList';
import { EditorPageFrame } from './EditorPageFrame';

const searchParams = Promise.resolve({});

function params<Values extends Record<string, string>>(values: Values) {
    return { params: Promise.resolve({ entityType: 'plant', ...values }) };
}

const pages = {
    attribute: () => AttributeDefinitionPage(params({ id: '30' })),
    attributeWithoutCategory: () =>
        AttributeDefinitionPage(params({ id: '31' })),
    attributeCategory: () =>
        AttributeDefinitionCategoryPage(params({ id: '2' })),
    attributeList: () => AttributeDefinitionsList({ entityTypeName: 'plant' }),
    createAttribute: async () => (
        <>
            <CreateAttributeDefinitionButton
                categoryName="information"
                entityTypeName="plant"
            />
            <CreateAttributeDefinitionCategoryButton entityTypeName="plant" />
        </>
    ),
    createType: () => CreateEntityTypePage(),
    createTypeCategory: () => CreateEntityTypeCategoryPage(),
    editType: () => EditEntityTypePage({ ...params({}), searchParams }),
    editTypeCategory: () =>
        EditEntityTypeCategoryPage(params({ categoryId: '4' })),
    record: () => EntityDetailsPage(params({ entityId: '7' })),
};

/** Real server pages on made-up data, see `directoryPagesMock.ts`. */
export function DirectoryPagesHarness({ page }: { page: keyof typeof pages }) {
    const [content, setContent] = useState<ReactNode>(null);

    useEffect(() => {
        function load() {
            void pages[page]().then(setContent);
        }

        load();
        window.addEventListener('directory-saved', load);
        return () => window.removeEventListener('directory-saved', load);
    }, [page]);

    return (
        <EditorPageFrame path="/admin/directories">{content}</EditorPageFrame>
    );
}
