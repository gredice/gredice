import { createHash } from 'node:crypto';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { basename, extname, join, posix } from 'node:path';
import { v5 } from 'uuid';
import type { KnowledgeAttachment } from '../../src/knowledge';
import { TransferProblem } from './fields';

export function sha(value: string | Buffer) {
    return createHash('sha256').update(value).digest('hex');
}
const mimeBySuffix = new Map([
    ['.png', 'image/png'],
    ['.jpg', 'image/jpeg'],
    ['.jpeg', 'image/jpeg'],
    ['.gif', 'image/gif'],
    ['.webp', 'image/webp'],
    ['.avif', 'image/avif'],
    ['.pdf', 'application/pdf'],
    ['.mov', 'video/quicktime'],
    ['.mp4', 'video/mp4'],
    ['.webm', 'video/webm'],
    ['.mp3', 'audio/mpeg'],
    ['.txt', 'text/plain'],
]);
export type TransferFile = KnowledgeAttachment & {
    read: () => Promise<Buffer>;
};

export async function inspectExport(root: string, sectionId: string) {
    const sources = new Map<string, string>();
    const assets = new Map<string, TransferFile>();
    if (!(await lstat(root)).isDirectory())
        throw new TransferProblem('Expected an extracted export directory');
    async function walk(dir: string) {
        const entries = await readdir(join(root, dir), { withFileTypes: true });
        for (const entry of entries.sort((a, b) =>
            a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
        )) {
            if (entry.name === '.DS_Store' || entry.name === '__MACOSX')
                continue;
            const relative = posix.join(dir, entry.name);
            if (entry.isDirectory() && !entry.name.startsWith('.')) {
                await walk(relative);
                continue;
            }
            if (!entry.isFile() || entry.name.startsWith('.'))
                throw new TransferProblem(
                    'Remove links, hidden or special files from input',
                );
            const absolute = join(root, relative);
            const key = relative.normalize('NFC');
            if (sources.has(key) || assets.has(key))
                throw new TransferProblem('Duplicate normalized file path');
            const suffix = extname(key).toLowerCase();
            const size = (await lstat(absolute)).size;
            if (size > 100 * 1024 * 1024)
                throw new TransferProblem('File exceeds 100 MiB');
            if (suffix === '.md' || suffix === '.csv') {
                sources.set(
                    key,
                    new TextDecoder('utf-8', { fatal: true })
                        .decode(await readFile(absolute))
                        .replaceAll('\r\n', '\n'),
                );
                continue;
            }
            if (['.html', '.htm', '.zip'].includes(suffix))
                throw new TransferProblem(
                    'Use an extracted Markdown/CSV export. Keep the HTML backup separate',
                );
            // Resolve only files discovered under root, never paths supplied by a link.
            const hash = sha(await readFile(absolute));
            const id = v5(`file/${key}`, sectionId);
            assets.set(key, {
                id,
                sectionId,
                name: basename(key),
                mime: mimeBySuffix.get(suffix) ?? 'application/octet-stream',
                size,
                hash,
                read: async () => {
                    const contents = await readFile(absolute);
                    if (contents.length !== size || sha(contents) !== hash)
                        throw new TransferProblem(
                            'Input changed during import',
                            id,
                        );
                    return contents;
                },
            });
        }
    }
    await walk('');
    return { sources, assets };
}
