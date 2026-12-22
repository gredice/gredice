import { notFound, redirect } from 'next/navigation';
import { auth } from '../../../../../lib/auth/auth';
import { KnownPages } from '../../../../../src/KnownPages';

export const dynamic = 'force-dynamic';

export default async function CmsPageLegacyDetailsPage({
    params,
}: {
    params: Promise<{ pageId: string }>;
}) {
    await auth(['admin']);
    const { pageId } = await params;
    const id = Number.parseInt(pageId, 10);

    if (Number.isNaN(id)) {
        notFound();
    }

    redirect(KnownPages.CmsPageEdit(id));
}
