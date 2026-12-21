import type { NextRequest } from 'next/server';
import { getHomepageMarkdownResponse } from '../../src/homepageMarkdown';

export function GET(request: NextRequest) {
    return getHomepageMarkdownResponse(request, 'explicit');
}

export const HEAD = GET;
