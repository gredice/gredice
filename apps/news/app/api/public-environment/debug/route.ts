import { getFeatureFlagRequest } from '@gredice/ui/FeatureFlagOverrides/server';
import { evaluate } from 'flags/next';
import { enablePublicEnvironmentDebugFlag } from '../../../flags';

export async function GET() {
    const [enabled] = await evaluate(
        [enablePublicEnvironmentDebugFlag],
        await getFeatureFlagRequest('news'),
    );
    return Response.json(
        { enabled },
        { headers: { 'Cache-Control': 'private, no-store' } },
    );
}
