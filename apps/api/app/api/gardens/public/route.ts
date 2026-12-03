import {
    readNarrowDirectoryBenchmark,
    useNarrowDirectoryBenchmark,
} from '../../../../lib/garden/publicGardenDirectoryBenchmark';
import { withApiParams } from '../../../../lib/http/apiRoute';
import gardensRoutes from '../../_handlers/gardensRoutes';

export const maxDuration = 300;

export async function GET(request: Request) {
    if (!useNarrowDirectoryBenchmark(request.headers)) {
        return gardensRoutes.getPublic.handler(request);
    }
    const { items, hit } = await readNarrowDirectoryBenchmark();
    return Response.json(
        { items },
        {
            headers: {
                'Server-Timing': `garden-directory;desc=TypeScript${hit ? 'Hit' : 'Miss'}`,
            },
        },
    );
}
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';

export const PATCH = withApiParams(gardensRoutes.patchByGardenId.handler, {
    gardenId: 'public',
});

export const DELETE = withApiParams(gardensRoutes.deleteByGardenId.handler, {
    gardenId: 'public',
});
