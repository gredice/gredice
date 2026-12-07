import { getHomepageMarkdownResponse } from '../../src/homepageMarkdown';
import { getDailyLandingPricing } from '../getLandingPricing';

export async function GET() {
    return getHomepageMarkdownResponse(
        'GET',
        await getDailyLandingPricing(),
        true,
    );
}

export function HEAD() {
    return getHomepageMarkdownResponse('HEAD', null, true);
}
