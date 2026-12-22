import {
    getAttributeDefinitionCategories,
    getEntityTypeByName,
} from '@gredice/storage';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { notFound } from 'next/navigation';
import {
    AdminDirectoryBreadcrumbs,
    AdminPageHeader,
} from '../../../../../../../components/admin/navigation';
import { auth } from '../../../../../../../lib/auth/auth';
import { KnownPages } from '../../../../../../../src/KnownPages';
import { FormInput } from './Form';

export default async function AttributeDefinitionCategoryDetailsPage({
    params,
}: {
    params: Promise<{ entityType: string; id: string }>;
}) {
    await auth(['admin']);
    const { entityType: entityTypeName, id: idString } = await params;
    const id = parseInt(idString, 10);
    if (Number.isNaN(id) || id < 0) {
        notFound();
    }

    const entityType = await getEntityTypeByName(entityTypeName);
    const categories = await getAttributeDefinitionCategories(entityTypeName);
    const category = categories.find((c) => c.id === id);
    if (!category || !entityType) {
        notFound();
    }

    const { name, label } = category;

    return (
        <Stack spacing={4}>
            <AdminPageHeader
                breadcrumbs={
                    <AdminDirectoryBreadcrumbs
                        entityTypeName={entityTypeName}
                        entityTypeLabel={entityType.label}
                        items={[
                            {
                                label: 'Atributi',
                                href: KnownPages.DirectoryEntityTypeAttributeDefinitions(
                                    entityTypeName,
                                ),
                            },
                            { label: 'Kategorije' },
                            { label: label },
                        ]}
                    />
                }
                heading={label}
            />
            <form>
                <Row spacing={4}>
                    <FormInput
                        category={category}
                        name="label"
                        label="Naziv"
                        value={label}
                    />
                    <FormInput
                        category={category}
                        name="name"
                        label="Oznaka"
                        value={name}
                    />
                </Row>
            </form>
        </Stack>
    );
}
