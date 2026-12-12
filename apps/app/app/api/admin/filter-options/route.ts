import { getAdminFilterOptions } from '@gredice/storage';
import { withAuth } from '../../../../lib/auth/auth';

export async function GET(request: Request) {
    return withAuth(['admin'], async () => {
        const params = new URL(request.url).searchParams;
        const source = params.get('source');
        const query = params.get('q')?.trim() ?? '';
        if (
            (source !== 'user' &&
                source !== 'account' &&
                source !== 'operation') ||
            query.length > 100 ||
            query.includes('\0')
        ) {
            return Response.json(
                { error: 'Neispravan upit.' },
                { status: 400 },
            );
        }

        return Response.json(await getAdminFilterOptions(source, { query }), {
            headers: { 'Cache-Control': 'private, no-store' },
        });
    });
}
