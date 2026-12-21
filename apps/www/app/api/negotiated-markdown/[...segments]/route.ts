import type { NextRequest } from 'next/server';
import { getPublicMarkdownResponse } from '../../../../lib/seo/getPublicMarkdownResponse';

export async function GET(
    request: NextRequest,
    { params }: RouteContext<'/api/negotiated-markdown/[...segments]'>,
) {
    return getPublicMarkdownResponse(
        request,
        (await params).segments,
        'negotiated',
    );
}

export const HEAD = GET;
