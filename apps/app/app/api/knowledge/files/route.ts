import { KnowledgeError, uploadKnowledgeFile } from '@gredice/storage';
import { withAuth } from '../../../../lib/auth/auth';
import { knowledgeRoles } from '../../../admin/knowledge/data';

export async function POST(request: Request) {
    return withAuth(knowledgeRoles, async ({ userId, user }) => {
        if (request.headers.get('sec-fetch-site') !== 'same-origin')
            return Response.json(
                { error: 'Neispravan zahtjev.' },
                { status: 403 },
            );
        const length = Number(request.headers.get('content-length'));
        if (!length || length > 4 * 1024 * 1024 + 16384)
            return Response.json(
                { error: 'Najveća veličina datoteke je 4 MB.' },
                { status: 413 },
            );
        try {
            const form = await request.formData();
            const file = form.get('file');
            const sectionId = form.get('sectionId');
            if (!(file instanceof File) || typeof sectionId !== 'string')
                return Response.json(
                    { error: 'Nedostaju podaci.' },
                    { status: 400 },
                );
            const saved = await uploadKnowledgeFile(
                { userId, admin: user.role === 'admin' },
                sectionId,
                file.name,
                file.type,
                Buffer.from(await file.arrayBuffer()),
            );
            return Response.json({ file: saved }, { status: 201 });
        } catch (error) {
            return Response.json(
                {
                    error:
                        error instanceof KnowledgeError
                            ? error.message
                            : 'Prijenos datoteke nije uspio.',
                },
                { status: 400 },
            );
        }
    });
}
