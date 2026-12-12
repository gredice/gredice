import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import type { KnowledgeItem } from '../../src/knowledge';
import { TransferProblem } from './fields';
import { sha, type TransferFile } from './files';
import { rewriteLinks } from './markdown';

type Snapshot = {
    section: { id: string; name: string };
    items: (KnowledgeItem & {
        sourceId: string | null;
        sourceHash: string | null;
    })[];
    files: TransferFile[];
};

function cell(value: string) {
    // Preserve original values in the manifest, guard the spreadsheet copy.
    const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value)
        ? `'${value}`
        : value;
    return `"${safe.replaceAll('"', '""')}"`;
}

function attachmentName(file: TransferFile) {
    // Use trusted content types for extensions, never a user-provided path.
    const known =
        /^(?:image\/(?:png|jpeg|gif|webp|avif)|video\/(?:webm|mp4)|application\/pdf)$/;
    const suffix = known.test(file.mime) ? file.mime.split('/')[1] : 'bin';
    return `${z.uuid().parse(file.id)}.${suffix}`;
}

export async function writeExport(
    folder: string,
    { section, items, files }: Snapshot,
) {
    await mkdir(folder, { mode: 0o700 });
    await mkdir(join(folder, 'files'));
    await mkdir(join(folder, 'pages'));
    const destinations = new Map<string, string>();
    for (const item of items) {
        const path = `${z.uuid().parse(item.id)}.md`;
        destinations.set(`/knowledge/${item.id}`, path);
        destinations.set(`/admin/knowledge/${item.id}`, path);
    }
    async function exportFile(file: TransferFile) {
        const name = attachmentName(file);
        const contents = await file.read();
        if (contents.length !== file.size || sha(contents) !== file.hash)
            throw new TransferProblem('Attachment integrity mismatch', file.id);
        await writeFile(join(folder, 'files', name), contents, {
            flag: 'wx',
            mode: 0o600,
        });
        destinations.set(`/api/knowledge/files/${file.id}`, `../files/${name}`);
    }
    for (let i = 0; i < files.length; i += 4) {
        await Promise.all(files.slice(i, i + 4).map(exportFile));
    }
    const warnings: { code: string; source: string }[] = [];
    const rows = [
        [
            'id',
            'kind',
            'title',
            'parentId',
            'position',
            'tags',
            'status',
            'owner',
            'category',
            'priority',
            'plannedDate',
            'startDate',
            'dueDate',
            'channels',
            'caption',
            'contentType',
            'media',
            'postUrl',
            'issueUrl',
            'properties',
            'updatedAt',
            'trashedAt',
            'sourceId',
            'markdown',
        ],
    ];
    for (const item of items) {
        const body = rewriteLinks(
            item.body,
            (url) => {
                const [base] = url.split(/[?#]/);
                const destination = destinations.get(base);
                if (destination)
                    return (
                        destination + (url.match(/#[a-zA-Z0-9_-]+$/)?.[0] ?? '')
                    );
                if (
                    /^\/(api\/knowledge\/files|(?:admin\/)?knowledge)\//.test(
                        url,
                    )
                )
                    warnings.push({
                        code: 'external-section-link',
                        source: item.id,
                    });
            },
            (code) => warnings.push({ code, source: item.id }),
        );
        const filename = `pages/${item.id}.md`;
        await writeFile(
            join(folder, filename),
            `# ${item.title}\n\n${body}\n`,
            { flag: 'wx', mode: 0o600 },
        );
        const fields = item.fields;
        rows.push([
            item.id,
            item.kind,
            item.title,
            item.parentId ?? '',
            String(item.position),
            item.tags.join(', '),
            fields.status ?? '',
            fields.owner ?? '',
            fields.category ?? '',
            fields.priority ?? '',
            fields.plannedDate ?? '',
            fields.startDate ?? '',
            fields.dueDate ?? '',
            fields.channels?.join(', ') ?? '',
            fields.caption ?? '',
            fields.contentType ?? '',
            fields.media?.join(', ') ?? '',
            fields.postUrl ?? '',
            fields.issueUrl ?? '',
            JSON.stringify(fields.properties ?? {}),
            item.updatedAt.toISOString(),
            item.trashedAt?.toISOString() ?? '',
            item.sourceId ?? '',
            filename,
        ]);
    }
    await writeFile(
        join(folder, 'index.csv'),
        `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`,
        { flag: 'wx', mode: 0o600 },
    );
    // A folder is complete only once its manifest was written.
    const manifest = {
        version: 1,
        section,
        items,
        files: files.map((file) => ({
            ...file,
            path: `files/${attachmentName(file)}`,
        })),
        warnings,
    };
    await writeFile(
        join(folder, 'manifest.json'),
        JSON.stringify(manifest, null, 2),
        { flag: 'wx', mode: 0o600 },
    );
    return { items: items.length, files: files.length, warnings };
}
