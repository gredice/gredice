import 'server-only';
import { normalizeEmailSearch } from '@gredice/storage';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '../../../../lib/auth/auth';
import { authCookieSettings } from '../../../../lib/auth/cookieSecurity';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { emailListQuery, isSearchId } from './emailListQuery';

// URLs appear in analytics and referrer logs. Keep the last few searches
// available for Back and other tabs, scoped to this admin and browser.
const cookieName = 'admin_mail_search';
const lifetime = 15 * 60;
type Search = { id: string; term: string; expires: number };

export function readSearches(
    value: string | undefined,
    userId: string,
): Search[] {
    if (!value || value.length > 3500) return [];
    try {
        const data = JSON.parse(Buffer.from(value, 'base64url').toString());
        if (data?.userId !== userId || !Array.isArray(data.searches)) return [];
        const searches: Search[] = [];
        for (const item of data.searches.slice(0, 3)) {
            if (
                typeof item?.id !== 'string' ||
                !isSearchId(item.id) ||
                typeof item.term !== 'string' ||
                typeof item.expires !== 'number' ||
                item.expires <= Date.now()
            )
                continue;
            const term = normalizeEmailSearch(item.term);
            if (term)
                searches.push({ id: item.id, term, expires: item.expires });
        }
        return searches;
    } catch {
        return [];
    }
}

async function currentSearches(userId: string) {
    return readSearches((await cookies()).get(cookieName)?.value, userId);
}

export async function emailSearchTerm(userId: string, id: string) {
    if (!id) return '';
    return (await currentSearches(userId)).find((item) => item.id === id)?.term;
}

export async function searchEmails(form: FormData) {
    'use server';
    const { user } = await auth(['admin']);
    function field(name: string) {
        const value = form.get(name);
        return typeof value === 'string' ? value : '';
    }
    const query = emailListQuery({
        status: field('status'),
        view: field('view'),
    });
    const term = normalizeEmailSearch(field('q'));
    if (term) {
        const recent = await currentSearches(user.id);
        const search = recent.find((item) => item.term === term) ?? {
            id: crypto.randomUUID(),
            term,
            expires: Date.now() + lifetime * 1000,
        };
        query.search = search.id;
        const searches = [
            search,
            ...recent.filter((item) => item.id !== search.id),
        ].slice(0, 3);
        const value = Buffer.from(
            JSON.stringify({ userId: user.id, searches }),
        ).toString('base64url');
        (await cookies()).set(cookieName, value, {
            httpOnly: true,
            sameSite: 'lax',
            secure: (await authCookieSettings()).secure,
            path: KnownPages.CommunicationEmails,
            maxAge: lifetime,
        });
    }
    redirect(listHref(KnownPages.CommunicationEmails, query));
}
