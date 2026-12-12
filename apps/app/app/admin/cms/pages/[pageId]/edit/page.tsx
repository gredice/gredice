import { getCmsPage, getEntitiesFormatted } from '@gredice/storage';
import { Breadcrumbs } from '@gredice/ui/Breadcrumbs';
import type { SharedFaqEntry } from '@gredice/ui/cms';
import { Stack } from '@gredice/ui/Stack';
import { notFound } from 'next/navigation';
import { AdminBreadcrumbLevelSelector } from '../../../../../../components/admin/navigation/AdminBreadcrumbLevelSelector';
import { auth } from '../../../../../../lib/auth/auth';
import {
    type ListSearchParams,
    listHref,
} from '../../../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../../../src/KnownPages';
import {
    autosaveCmsPageAction,
    deleteCmsPageAction,
    updateCmsPageAction,
} from '../../actions';
import { CmsPageForm } from '../../CmsPageForm';
import { cmsListQuery } from '../../cmsListQuery';

export const dynamic = 'force-dynamic';

export default async function EditCmsPagePage({
    params,
    searchParams,
}: {
    searchParams: Promise<ListSearchParams>;
    params: Promise<{ pageId: string }>;
}) {
    await auth(['admin']);

    const { pageId } = await params;
    const id = Number.parseInt(pageId, 10);
    if (Number.isNaN(id)) {
        notFound();
    }

    const page = await getCmsPage(id);
    if (!page) {
        notFound();
    }

    const query = cmsListQuery(await searchParams);
    const updateAction = updateCmsPageAction.bind(null, id, query);
    const autosaveAction = autosaveCmsPageAction.bind(null, id);
    const deleteAction = deleteCmsPageAction.bind(null, id, query);

    return (
        <Stack spacing={8}>
            <CmsPageForm
                page={page}
                faqEntries={await getEntitiesFormatted<SharedFaqEntry>('faq')}
                action={updateAction}
                formId={`cms-page-${id}-edit-form`}
                autosaveAction={autosaveAction}
                deleteAction={deleteAction}
                breadcrumbs={
                    <Breadcrumbs
                        items={[
                            {
                                label: (
                                    <AdminBreadcrumbLevelSelector
                                        currentHref={listHref(
                                            KnownPages.CmsPages,
                                            query,
                                        )}
                                    />
                                ),
                            },
                            { label: page.title },
                        ]}
                    />
                }
                heading="Uredi stranicu"
            />
        </Stack>
    );
}
