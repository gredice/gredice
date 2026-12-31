'use server';

import { randomUUID } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
    type CmsPageState,
    type CreateCmsPageInput,
    createCmsPage,
    getCmsPage,
    isCmsPageContentKind,
    isCmsPageState,
    normalizeCmsPageSlug,
    restoreCmsPageRevision,
    softDeleteCmsPage,
    updateCmsPage,
    updateCmsPageState,
} from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '../../../../lib/auth/auth';
import { revalidatePublicNewsPages } from '../../../../lib/revalidation/publicNewsPages';
import {
    formInstant,
    formOptionalText,
    formText,
    parseInstant,
} from '../../../../lib/utils/formValues';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import {
    outdatedEditorMessage,
    saveConflictMessage,
} from '../saveConflictMessage';
import { type CmsListQuery, cmsListQuery } from './cmsListQuery';

const maxCmsMarkdownImageSizeBytes = 10 * 1024 * 1024;
const cmsMarkdownImageContentTypeExtensions: Record<string, string> = {
    'image/avif': 'avif',
    'image/gif': 'gif',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};

export type CmsPageAutosaveState =
    | {
          success: true;
          message: string;
          savedAt: string;
          /** The version this save wrote, for the next save of the same tab. */
          updatedAt: string;
      }
    | {
          success: false;
          message: string;
          /** Somebody else changed the page first, so nothing was written. */
          conflict?: true;
      };

export type CmsPageFormState = CmsPageAutosaveState | null;

function formImagePoiCoordinate(formData: FormData, key: string) {
    const rawValue = formText(formData, key).trim();
    if (!rawValue) {
        return 50;
    }

    const value = Number(rawValue);
    return Number.isInteger(value) && value >= 0 && value <= 100 ? value : 50;
}

function toCmsImagePathSegment(value: string) {
    const normalized = value
        .trim()
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);

    return normalized || 'image';
}

function cmsMarkdownImageFileName(file: File) {
    const trimmedName = file.name.trim();
    const extensionSeparatorIndex = trimmedName.lastIndexOf('.');
    const hasExtension =
        extensionSeparatorIndex > 0 &&
        extensionSeparatorIndex < trimmedName.length - 1;
    const rawName = hasExtension
        ? trimmedName.slice(0, extensionSeparatorIndex)
        : trimmedName;
    const contentTypeExtension =
        cmsMarkdownImageContentTypeExtensions[file.type];

    if (!contentTypeExtension) {
        throw new Error('Podržane su samo AVIF, GIF, JPEG, PNG i WebP slike.');
    }

    return `${toCmsImagePathSegment(rawName)}.${contentTypeExtension}`;
}

function cmsCdnPublicUrl(pathname: string) {
    const { CDN_R2_PUBLIC_URL } = process.env;
    if (!CDN_R2_PUBLIC_URL) {
        throw new Error('CDN konfiguracija nije postavljena.');
    }

    return `${CDN_R2_PUBLIC_URL.replace(/\/+$/u, '')}/${pathname}`;
}

/**
 * Only the publishing buttons send `publishState`, any other save leaves the
 * status alone. `expectedState` is the status the editor shows.
 */
function formPageState(
    formData: FormData,
    key: 'publishState' | 'expectedState',
) {
    const value = formText(formData, key);
    return isCmsPageState(value) ? value : undefined;
}

function formCmsPageContentKind(formData: FormData) {
    const value = formText(formData, 'contentKind');
    return isCmsPageContentKind(value) ? value : 'page';
}

function formTags(formData: FormData) {
    return formData
        .getAll('tags')
        .flatMap((value) => (typeof value === 'string' ? value.split(',') : []))
        .map((value) => value.trim())
        .filter((value) => value.length > 0);
}

function cmsPageInputFromForm(
    formData: FormData,
): Omit<CreateCmsPageInput, 'state'> {
    const title = formText(formData, 'title');
    const slug = formText(formData, 'slug') || title;

    return {
        title,
        slug,
        contentKind: formCmsPageContentKind(formData),
        category: formOptionalText(formData, 'category'),
        tags: formTags(formData),
        content: formOptionalText(formData, 'content'),
        metaTitle: formOptionalText(formData, 'metaTitle'),
        metaDescription: formOptionalText(formData, 'metaDescription'),
        metaImageUrl: formOptionalText(formData, 'metaImageUrl'),
        metaImagePoiX: formImagePoiCoordinate(formData, 'metaImagePoiX'),
        metaImagePoiY: formImagePoiCoordinate(formData, 'metaImagePoiY'),
        seoImageUrl: formOptionalText(formData, 'seoImageUrl'),
        canonicalPath: formOptionalText(formData, 'canonicalPath'),
        noIndex: formData.get('noIndex') === 'on',
        publishedAt: formInstant(formData, 'publishedAt', 'Datum objave'),
    };
}

function cmsPageErrorMessage(error: unknown) {
    if (error instanceof Error) {
        return error.message;
    }

    return 'Spremanje stranice nije uspjelo.';
}

export async function uploadCmsMarkdownImage(formData: FormData) {
    await auth(['admin']);

    const file = formData.get('file');
    if (!(file instanceof File)) {
        throw new Error('Slika je obavezna.');
    }

    if (file.size <= 0) {
        throw new Error('Slika je prazna.');
    }

    if (file.size > maxCmsMarkdownImageSizeBytes) {
        throw new Error('Slika smije imati najviše 10 MB.');
    }

    const {
        CDN_R2_ACCESS_KEY_ID,
        CDN_R2_SECRET_ACCESS_KEY,
        CDN_R2_BUCKET_NAME,
        CDN_R2_ENDPOINT,
    } = process.env;
    if (
        !CDN_R2_ACCESS_KEY_ID ||
        !CDN_R2_SECRET_ACCESS_KEY ||
        !CDN_R2_BUCKET_NAME ||
        !CDN_R2_ENDPOINT
    ) {
        throw new Error('R2 konfiguracija nije postavljena.');
    }

    const safeFileName = cmsMarkdownImageFileName(file);
    const pathname = `cms/markdown/${randomUUID()}-${safeFileName}`;
    const client = new S3Client({
        region: 'auto',
        endpoint: CDN_R2_ENDPOINT,
        credentials: {
            accessKeyId: CDN_R2_ACCESS_KEY_ID,
            secretAccessKey: CDN_R2_SECRET_ACCESS_KEY,
        },
    });

    await client.send(
        new PutObjectCommand({
            Bucket: CDN_R2_BUCKET_NAME,
            Key: pathname,
            Body: Buffer.from(await file.arrayBuffer()),
            ContentType: file.type,
        }),
    );

    return {
        url: cmsCdnPublicUrl(pathname),
    };
}

function revalidateCmsPagePaths(pageId: number) {
    revalidatePath(KnownPages.CmsPages);
    revalidatePath(KnownPages.CmsPageEdit(pageId));
}

async function revalidatePublicCmsPagePaths(slugs: string[]) {
    for (const slug of new Set(slugs)) {
        revalidatePath(`/${slug}`);
        revalidatePath(`/api/directories/pages/${slug}`);
    }
    revalidatePath('/api/directories/pages');
    revalidatePath('/api/news/blog');
    revalidatePath('/api/news/changelog');
    revalidatePath('/novosti');
    revalidatePath('/novosti/sto-je-novo');
    await revalidatePublicNewsPages(slugs);
}

export async function createCmsPageAction(
    query: CmsListQuery,
    _previousState: CmsPageFormState,
    formData: FormData,
): Promise<CmsPageAutosaveState> {
    const authContext = await auth(['admin']);
    const state = formPageState(formData, 'publishState');

    let pageId: number;
    let slug: string;
    try {
        const payload = cmsPageInputFromForm(formData);
        slug = payload.slug;
        pageId = await createCmsPage(
            { ...payload, state },
            {
                id: authContext.user.id,
                name: authContext.user.userName,
            },
        );
    } catch (error) {
        return {
            success: false,
            message: cmsPageErrorMessage(error),
        };
    }

    revalidateCmsPagePaths(pageId);
    if (state === 'published') {
        await revalidatePublicCmsPagePaths([normalizeCmsPageSlug(slug)]);
    }
    redirect(listHref(KnownPages.CmsPageEdit(pageId), cmsListQuery(query)));
}

/** Saves the form over the version it was opened with, and nothing newer. */
async function saveCmsPageForm(
    pageId: number,
    formData: FormData,
    state?: CmsPageState,
): Promise<CmsPageAutosaveState> {
    const authContext = await auth(['admin']);

    const expectedUpdatedAt = parseInstant(formText(formData, 'updatedAt'));
    if (!expectedUpdatedAt) {
        return { success: false, message: outdatedEditorMessage('page') };
    }

    const existingPage = await getCmsPage(pageId);
    let savedPage: Awaited<ReturnType<typeof updateCmsPage>>;
    try {
        savedPage = await updateCmsPage(
            {
                ...cmsPageInputFromForm(formData),
                id: pageId,
                state,
                expectedState: formPageState(formData, 'expectedState'),
                expectedUpdatedAt,
            },
            {
                id: authContext.user.id,
                name: authContext.user.userName,
            },
        );
    } catch (error) {
        return {
            success: false,
            message: cmsPageErrorMessage(error),
        };
    }
    if (!savedPage) {
        return {
            success: false,
            message: saveConflictMessage('page'),
            conflict: true,
        };
    }

    revalidateCmsPagePaths(pageId);
    // "Vrati u izradu" on a draft is one whose answer got lost, maybe before
    // the public site was refreshed.
    const isRepeatedUnpublish =
        state === 'draft' && existingPage?.state === 'draft';
    if (
        savedPage.state === 'published' ||
        existingPage?.state === 'published' ||
        isRepeatedUnpublish
    ) {
        const publicSlugs = [existingPage?.slug, savedPage.slug].filter(
            (slug): slug is string => Boolean(slug),
        );
        await revalidatePublicCmsPagePaths(publicSlugs);
    }
    return {
        success: true,
        message: 'Promjene spremljene.',
        savedAt: new Date().toISOString(),
        updatedAt: savedPage.updatedAt.toISOString(),
    };
}

/** The publishing buttons of an existing page. */
export async function updateCmsPageAction(
    pageId: number,
    _previousState: CmsPageFormState,
    formData: FormData,
): Promise<CmsPageAutosaveState> {
    return saveCmsPageForm(
        pageId,
        formData,
        formPageState(formData, 'publishState'),
    );
}

export async function autosaveCmsPageAction(
    pageId: number,
    formData: FormData,
): Promise<CmsPageAutosaveState> {
    return saveCmsPageForm(pageId, formData);
}

export async function publishCmsPageAction(pageId: number) {
    const authContext = await auth(['admin']);

    let slug = '';

    try {
        const page = await getCmsPage(pageId);
        slug = page?.slug ?? '';
        await updateCmsPageState(pageId, 'published', {
            id: authContext.user.id,
            name: authContext.user.userName,
        });
    } catch (error) {
        const message = encodeURIComponent(cmsPageErrorMessage(error));
        redirect(`${KnownPages.CmsPageEdit(pageId)}?publishError=${message}`);
    }
    revalidateCmsPagePaths(pageId);
    if (slug) {
        await revalidatePublicCmsPagePaths([slug]);
    }
}

export async function unpublishCmsPageAction(pageId: number) {
    const authContext = await auth(['admin']);
    const page = await getCmsPage(pageId);

    await updateCmsPageState(pageId, 'draft', {
        id: authContext.user.id,
        name: authContext.user.userName,
    });
    revalidateCmsPagePaths(pageId);
    if (page?.state === 'published') {
        await revalidatePublicCmsPagePaths([page.slug]);
    }
}

export async function deleteCmsPageAction(pageId: number, query: CmsListQuery) {
    const authContext = await auth(['admin']);
    const page = await getCmsPage(pageId);

    await softDeleteCmsPage(pageId, {
        id: authContext.user.id,
        name: authContext.user.userName,
    });
    revalidateCmsPagePaths(pageId);
    if (page?.state === 'published') {
        await revalidatePublicCmsPagePaths([page.slug]);
    }
    redirect(listHref(KnownPages.CmsPages, cmsListQuery(query)));
}

export async function restoreCmsPageRevisionAction(
    pageId: number,
    revisionId: number,
) {
    const authContext = await auth(['admin']);
    const existingPage = await getCmsPage(pageId);
    await restoreCmsPageRevision(pageId, revisionId, {
        id: authContext.user.id,
        name: authContext.user.userName,
    });
    revalidateCmsPagePaths(pageId);
    const restoredPage = await getCmsPage(pageId);
    if (
        existingPage?.state === 'published' ||
        restoredPage?.state === 'published'
    ) {
        await revalidatePublicCmsPagePaths(
            [existingPage?.slug, restoredPage?.slug].filter(
                (slug): slug is string => Boolean(slug),
            ),
        );
    }
}
