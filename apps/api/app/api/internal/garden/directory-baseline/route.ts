import { hasDirectoryBenchmarkToken } from '../../../../../lib/garden/publicGardenDirectoryBenchmark';
import gardensRoutes from '../../../_handlers/gardensRoutes';

export const maxDuration = 300;

export function GET(request: Request) {
    if (
        process.env.VERCEL_ENV !== 'preview' ||
        !hasDirectoryBenchmarkToken(request.headers)
    ) {
        return Response.json({ error: 'Not Found' }, { status: 404 });
    }
    return gardensRoutes.getPublic.handler(request);
}
