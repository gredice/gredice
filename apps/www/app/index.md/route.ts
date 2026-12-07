import { getHomepageMarkdownResponse } from '../../src/homepageMarkdown';

export function GET() {
    return getHomepageMarkdownResponse('GET', true);
}

export function HEAD() {
    return getHomepageMarkdownResponse('HEAD', true);
}
