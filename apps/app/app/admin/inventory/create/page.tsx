import { getEntityTypes } from '@gredice/storage';
import { Breadcrumbs } from '@gredice/ui/Breadcrumbs';
import { Card } from '@gredice/ui/Card';
import { Input } from '@gredice/ui/Input';
import { SelectItems } from '@gredice/ui/SelectItems';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { AdminPageHeader } from '../../../../components/admin/navigation';
import { AdminBreadcrumbLevelSelector } from '../../../../components/admin/navigation/AdminBreadcrumbLevelSelector';
import { SubmitButton } from '../../../../components/shared/SubmitButton';
import { UnsavedChangesGuard } from '../../../../components/shared/UnsavedChangesGuard';
import { auth } from '../../../../lib/auth/auth';
import { createInventoryConfigAction } from '../../../(actions)/inventoryActions';

export const dynamic = 'force-dynamic';

export default async function CreateInventoryPage() {
    await auth(['admin']);

    const entityTypes = await getEntityTypes();
    const entityTypeItems = entityTypes.map((et) => ({
        value: et.name,
        label: et.label,
    }));

    return (
        <Stack spacing={8}>
            <AdminPageHeader
                breadcrumbs={
                    <Breadcrumbs
                        items={[
                            {
                                label: <AdminBreadcrumbLevelSelector />,
                            },
                            { label: 'Nova zaliha' },
                        ]}
                    />
                }
                heading="Nova zaliha"
            />

            <Stack spacing={4}>
                <Typography level="h2" className="text-2xl" semiBold>
                    Nova zaliha
                </Typography>
                <Typography level="body1" secondary>
                    Konfigurirajte novu zalihu za praćenje inventara entiteta.
                </Typography>
            </Stack>

            <Card className="max-w-2xl">
                <Stack spacing={8} className="p-6">
                    <form action={createInventoryConfigAction}>
                        <UnsavedChangesGuard />
                        <Stack spacing={8}>
                            <Stack spacing={6}>
                                <SelectItems
                                    name="entityTypeName"
                                    label="Tip entiteta"
                                    placeholder="Odaberite tip entiteta"
                                    items={entityTypeItems}
                                    required
                                />
                                <Input
                                    name="label"
                                    label="Naziv zalihe"
                                    placeholder="npr. Sjemenke, Alati, Gnojivo"
                                    required
                                />
                                <SelectItems
                                    name="defaultTrackingType"
                                    label="Zadani način praćenja"
                                    items={[
                                        { value: 'pieces', label: 'Komadi' },
                                        {
                                            value: 'serialNumber',
                                            label: 'Serijski broj',
                                        },
                                    ]}
                                    defaultValue="pieces"
                                />
                            </Stack>
                            <SubmitButton
                                variant="solid"
                                className="w-fit"
                                pendingLabel="Kreiranje…"
                            >
                                Kreiraj zalihu
                            </SubmitButton>
                        </Stack>
                    </form>
                </Stack>
            </Card>
        </Stack>
    );
}
