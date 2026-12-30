import { del, list } from '@vercel/blob';
import type { NextRequest } from 'next/server';
import { handleWallpaperBlobCleanupCron } from '../../../../../lib/wallpapers/macOSDynamicWallpaperBlobCleanup';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    return handleWallpaperBlobCleanupCron(request, { list, del });
}
