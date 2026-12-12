import { getEntitiesFormatted } from '@gredice/storage';
import { Breadcrumbs } from '@gredice/ui/Breadcrumbs';
import type { SharedFaqEntry } from '@gredice/ui/cms';
import { Stack } from '@gredice/ui/Stack';
import { AdminBreadcrumbLevelSelector } from '../../../../../components/admin/navigation/AdminBreadcrumbLevelSelector';
import { auth } from '../../../../../lib/auth/auth';
import {
    type ListSearchParams,
    listHref,
    listValue,
} from '../../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../../src/KnownPages';
import { createCmsPageAction } from '../actions';
import { CmsPageForm, type CmsPageFormTemplate } from '../CmsPageForm';
import { cmsListQuery } from '../cmsListQuery';

export const dynamic = 'force-dynamic';

type CmsPageTemplateKey = 'blog' | 'changelog';

const blogTemplate: CmsPageFormTemplate = {
    contentKind: 'blog',
    category: 'Vrt',
    tags: ['Vrt'],
    content: JSON.stringify(
        [
            {
                component: 'PageHeader',
                header: 'Naslov blog objave',
                description: 'Kratki uvod u temu blog objave.',
            },
            {
                component: 'MarkdownBlock',
                markdown:
                    '## Uvod\n\nOvdje upiši tekst blog objave.\n\n## Detalji\n\nDodaj savjete, primjere i poveznice.',
            },
        ],
        null,
        2,
    ),
};

const changelogTemplate: CmsPageFormTemplate = {
    contentKind: 'changelog',
    tags: ['Vrt'],
    content: JSON.stringify(
        [
            {
                component: 'MediaBlock',
                tagline: 'Što je novo',
                header: 'Naziv novosti',
                description: 'Kratki sažetak promjene ili nove značajke.',
                assetUrl: '',
                assetAlt: '',
            },
            {
                component: 'MarkdownBlock',
                markdown:
                    '## Što se promijenilo?\n\nOpiši promjenu, kome pomaže i kako je korisnici mogu isprobati.',
            },
        ],
        null,
        2,
    ),
};

function cmsPageTemplate(key: string | undefined) {
    const templateKey = key as CmsPageTemplateKey | undefined;
    if (templateKey === 'blog') {
        return blogTemplate;
    }

    if (templateKey === 'changelog') {
        return changelogTemplate;
    }

    return undefined;
}

function pageHeading(template: CmsPageFormTemplate | undefined) {
    if (template?.contentKind === 'blog') {
        return 'Nova Blog objava';
    }

    if (template?.contentKind === 'changelog') {
        return 'Novi changelog zapis';
    }

    return 'Nova stranica';
}

export default async function CreateCmsPagePage({
    searchParams,
}: {
    searchParams: Promise<ListSearchParams>;
}) {
    await auth(['admin']);
    const params = await searchParams;
    const query = cmsListQuery(params);
    const templateKey = listValue(params.template);
    const template = cmsPageTemplate(templateKey);
    const heading = pageHeading(template);

    return (
        <Stack spacing={8}>
            <CmsPageForm
                faqEntries={await getEntitiesFormatted<SharedFaqEntry>('faq')}
                action={createCmsPageAction.bind(null, query)}
                formId="cms-page-create-form"
                template={template}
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
                            { label: heading },
                        ]}
                    />
                }
                heading={heading}
            />
        </Stack>
    );
}
