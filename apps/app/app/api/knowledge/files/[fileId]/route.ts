import { downloadKnowledgeFile } from '@gredice/storage';
import { withAuth } from '../../../../../lib/auth/auth';
import { knowledgeRoles } from '../../../../admin/knowledge/data';

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ fileId: string }> },
) {
    return withAuth(knowledgeRoles, async ({ userId, user }) => {
        try {
            const { fileId } = await params;
            const { file, bytes } = await downloadKnowledgeFile(
                { userId, admin: user.role === 'admin' },
                fileId,
            );
            const inline = /^image\/(?:png|jpeg|gif|webp|avif)$/.test(
                file.mime,
            );
            const filename = encodeURIComponent(file.name).replaceAll(
                "'",
                '%27',
            );
            return new Response(new Blob([new Uint8Array(bytes)]).stream(), {
                headers: {
                    'Content-Type': inline
                        ? file.mime
                        : 'application/octet-stream',
                    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${filename}`,
                    'Content-Security-Policy': "default-src 'none'; sandbox",
                    'X-Content-Type-Options': 'nosniff',
                    'Cache-Control': 'private, no-store',
                    'Cross-Origin-Resource-Policy': 'same-origin',
                },
            });
        } catch {
            return new Response(null, { status: 404 });
        }
    });
}
