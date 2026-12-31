import { getEntityTypeCategories } from '@gredice/storage';
import { Card } from '@gredice/ui/Card';
import { Input } from '@gredice/ui/Input';
import { SelectItems } from '@gredice/ui/SelectItems';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { availableIcons } from '../../../../../components/admin/directories/EntityTypeIcon';
import {
    AdminDirectoryBreadcrumbs,
    AdminPageHeader,
} from '../../../../../components/admin/navigation';
import { SubmitButton } from '../../../../../components/shared/SubmitButton';
import { auth } from '../../../../../lib/auth/auth';
import { submitCreateForm } from '../../../../(actions)/entityFormActions';

export const dynamic = 'force-dynamic';

export default async function CreateEntityTypePage() {
    await auth(['admin']);

    const categories = await getEntityTypeCategories();
    const categoryItems = [
        { value: 'none', label: 'Bez kategorije' },
        ...categories.map((category) => ({
            value: category.id.toString(),
            label: category.label,
        })),
    ];

    const iconItems = [
        { value: '', label: 'Zadano (File)' },
        ...availableIcons.map((name) => ({
            value: name,
            label: name,
        })),
    ];

    return (
        <Stack spacing={8}>
            <AdminPageHeader
                breadcrumbs={
                    <AdminDirectoryBreadcrumbs
                        items={[{ label: 'Novi tip zapisa' }]}
                    />
                }
                heading="Novi tip zapisa"
            />

            <Stack spacing={4}>
                <Typography level="h2" className="text-2xl" semiBold>
                    Novi tip zapisa
                </Typography>
                <Typography level="body1" secondary>
                    Unesite podatke za novi tip zapisa koji će biti dostupan u
                    direktoriju.
                </Typography>
            </Stack>

            <Card className="max-w-2xl">
                <Stack spacing={8} className="p-6">
                    <form action={submitCreateForm}>
                        <Stack spacing={8}>
                            <Stack spacing={6}>
                                <Input
                                    name="name"
                                    label="Naziv"
                                    placeholder="npr. biljka, alat, artikl"
                                    required
                                />
                                <Input
                                    name="label"
                                    label="Labela"
                                    placeholder="npr. Biljka, Alat, Artikl"
                                    required
                                />
                                <SelectItems
                                    name="icon"
                                    label="Ikona"
                                    placeholder="Odaberite ikonu"
                                    items={iconItems}
                                />
                                <SelectItems
                                    name="categoryId"
                                    label="Kategorija"
                                    placeholder="Odaberite kategoriju"
                                    items={categoryItems}
                                />
                                <SelectItems
                                    name="isRoot"
                                    label="Pozicija u izborniku"
                                    items={[
                                        { value: 'true', label: 'Root' },
                                        { value: 'false', label: 'Shadow' },
                                    ]}
                                    defaultValue="true"
                                />
                            </Stack>
                            <SubmitButton
                                variant="solid"
                                pendingLabel="Stvaranje…"
                                className="w-fit"
                            >
                                Stvori tip zapisa
                            </SubmitButton>
                        </Stack>
                    </form>
                </Stack>
            </Card>
        </Stack>
    );
}
