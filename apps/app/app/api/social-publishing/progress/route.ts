import { listSocialPosts } from '@gredice/storage';
import { withAuth } from '../../../../lib/auth/auth';
import {
    maxTrackedPosts,
    socialPostProgress,
} from '../../../../src/social/socialPublishingProgress';

export async function GET(request: Request) {
    return withAuth(['admin'], async () => {
        const ids = new URL(request.url).searchParams.getAll('id').map(Number);
        if (
            !ids.length ||
            ids.length > maxTrackedPosts ||
            ids.some(
                (id) => !Number.isSafeInteger(id) || id < 1 || id > 2147483647,
            )
        )
            return Response.json(
                { error: 'Neispravne objave.' },
                { status: 400 },
            );
        const posts = await listSocialPosts({ ids });
        return Response.json(posts.map(socialPostProgress), {
            headers: { 'Cache-Control': 'private, no-store' },
        });
    });
}
