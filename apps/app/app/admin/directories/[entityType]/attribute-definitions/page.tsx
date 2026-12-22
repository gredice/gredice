import { getEntityTypeByName } from '@gredice/storage';
import { Stack } from '@gredice/ui/Stack';
import { notFound } from 'next/navigation';
import { AttributeDefinitionsList } from '../../../../../components/admin/directories';
import {
    AdminDirectoryBreadcrumbs,
    AdminPageHeader,
} from '../../../../../components/admin/navigation';
import { auth } from '../../../../../lib/auth/auth';

export const dynamic = 'force-dynamic';

export default async function AttributesPage({
    params,
}: {
    params: Promise<{ entityType: string }>;
}) {
    await auth(['admin']);
    const { entityType: entityTypeName } = await params;
    const entityType = await getEntityTypeByName(entityTypeName);
    if (!entityType) {
        return notFound();
    }

    return (
        <Stack spacing={4}>
            <AdminPageHeader
                breadcrumbs={
                    <AdminDirectoryBreadcrumbs
                        entityTypeName={entityTypeName}
                        entityTypeLabel={entityType.label}
                        items={[{ label: 'Atributi' }]}
                    />
                }
                heading="Atributi"
            />
            <AttributeDefinitionsList entityTypeName={entityTypeName} />
        </Stack>
    );
}
