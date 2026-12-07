import { getHomepageMarkdownResponse } from '../../../src/homepageMarkdown';
import { getDailyLandingPricing } from '../../getLandingPricing';

export async function GET() {
    return getHomepageMarkdownResponse(
        'GET',
        await getDailyLandingPricing(),
        false,
    );
}

export function HEAD() {
    return getHomepageMarkdownResponse('HEAD', null, false);
}
