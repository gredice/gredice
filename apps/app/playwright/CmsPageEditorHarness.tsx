import type { SelectCmsPage } from '@gredice/storage';
import type { CmsPageAutosaveState } from '../app/admin/cms/pages/actions';
import { CmsPageForm } from '../app/admin/cms/pages/CmsPageForm';
import { KnownPages } from '../src/KnownPages';
import { EditorPageFrame } from './EditorPageFrame';
import {
    holdsValues,
    saveRecord,
    useRefreshedRecord,
} from './recordServerMock';

const savedPage: SelectCmsPage = {
    id: 12,
    slug: 'jesenska-sadnja',
    title: 'Jesenska sadnja',
    content: JSON.stringify([
        { component: 'TextBlock', header: 'Uvod', description: 'Prvi tekst' },
        { component: 'CalloutBlock', header: 'Savjet', description: 'Drugi' },
        { component: 'PageHeader', header: 'Kraj', description: 'Treći' },
    ]),
    contentKind: 'page',
    category: null,
    tags: [],
    state: 'draft',
    publishedAt: null,
    metaTitle: 'Jesenska sadnja',
    metaDescription: 'Što saditi u jesen.',
    metaImageUrl: null,
    metaImagePoiX: 50,
    metaImagePoiY: 50,
    seoImageUrl: null,
    canonicalPath: null,
    noIndex: false,
    createdAt: new Date('2026-12-01T09:00:00Z'),
    updatedAt: new Date('2026-12-26T09:00:00.125Z'),
    isDeleted: false,
};

async function saveForm(
    name: 'automatic' | 'create' | 'publish',
    formData: FormData,
    loadedState = 'draft',
): Promise<CmsPageAutosaveState> {
    const values = Object.fromEntries(formData);
    const { expectedState, publishState, updatedAt, ...content } = values;
    const status =
        name !== 'automatic' && typeof publishState === 'string'
            ? publishState
            : undefined;
    const saved = await saveRecord(
        {
            name,
            values,
            version:
                name === 'create'
                    ? savedPage.updatedAt.toISOString()
                    : updatedAt,
            status,
        },
        // The same rule as in `updateCmsPage`.
        (stored) =>
            holdsValues(stored, content) &&
            (document.documentElement.dataset.recordStatus ?? loadedState) ===
                (status ?? expectedState),
    );
    if ('hasConflict' in saved) {
        return { success: false, message: 'Sukob.', conflict: true };
    }
    if ('error' in saved) {
        return { success: false, message: saved.error };
    }
    return {
        success: true,
        message: 'Promjene spremljene.',
        savedAt: saved.updatedAt,
        updatedAt: saved.updatedAt,
    };
}

async function createPage(formData: FormData): Promise<CmsPageAutosaveState> {
    const answer = await saveForm('create', formData);
    if (!answer.success) return answer;
    // The real action opens the new page instead of an answer.
    await new Promise((resolve) => setTimeout(resolve, 50));
    window.location.assign(KnownPages.CmsPageEdit(12));
    return new Promise(() => {});
}

/** An open page, or with `isNew` the form of a new one. */
export function CmsPageEditorHarness({
    content,
    isNew = false,
    publishedAt,
    sections,
    state = 'draft',
}: {
    /** The stored text, when it is not made of sections. */
    content?: string;
    isNew?: boolean;
    publishedAt?: string;
    /** The stored content, instead of three short sections. */
    sections?: Record<string, unknown>[];
    state?: string;
}) {
    const refreshed = useRefreshedRecord();

    if (isNew) {
        return (
            <EditorPageFrame path={KnownPages.CmsPageCreate}>
                <CmsPageForm
                    action={(_previous, formData) => createPage(formData)}
                />
            </EditorPageFrame>
        );
    }

    return (
        <EditorPageFrame path={KnownPages.CmsPageEdit(12)}>
            <CmsPageForm
                action={(_previous, formData) =>
                    saveForm('publish', formData, state)
                }
                autosaveAction={(formData) =>
                    saveForm('automatic', formData, state)
                }
                page={{
                    ...savedPage,
                    content:
                        content ??
                        (sections
                            ? JSON.stringify(sections)
                            : savedPage.content),
                    publishedAt: publishedAt ? new Date(publishedAt) : null,
                    state: refreshed.status ?? state,
                    updatedAt: new Date(refreshed.version),
                }}
            />
        </EditorPageFrame>
    );
}
