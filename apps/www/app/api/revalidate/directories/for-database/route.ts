import { publicReadDatabaseIdentity } from '@gredice/storage';
import { type NextRequest, NextResponse } from 'next/server';
import { POST as revalidateDirectories } from '../route';

export async function POST(request: NextRequest) {
    // Previews can point at isolated Neon branches or share production data.
    const expected = process.env.GREDICE_WWW_REVALIDATE_SECRET?.trim();
    if (!expected || request.headers.get('x-revalidate-secret') !== expected)
        return NextResponse.json(
            { error: 'Invalid credentials.' },
            { status: 401 },
        );
    const database = publicReadDatabaseIdentity();
    if (!database || request.headers.get('x-gredice-database') !== database)
        return NextResponse.json({ revalidated: false });
    return revalidateDirectories(request);
}
