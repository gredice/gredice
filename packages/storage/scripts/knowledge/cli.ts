import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import {
    defaultKnowledgeSection,
    KnowledgeError,
} from '../../src/repositories/knowledgeValidation';
import { writeExport } from './export';
import { TransferProblem } from './fields';
import { planImport } from './notion';

let closeStorage: (() => Promise<void>) | undefined;
async function transferRepo() {
    const db = await import('../../src/storage');
    closeStorage = db.closeStorage;
    return import('../../src/repositories/knowledgeTransferRepo');
}

const help = `knowledge import --input DIR --section UUID [--mapping JSON_FILE] [--apply --owner ADMIN_ID --name NAME]
knowledge export --output NEW_DIR --section UUID`;

async function main() {
    const { values, positionals } = parseArgs({
        allowPositionals: true,
        options: {
            input: { type: 'string' },
            output: { type: 'string' },
            section: { type: 'string' },
            mapping: { type: 'string' },
            apply: { type: 'boolean' },
            owner: { type: 'string' },
            name: { type: 'string' },
            help: { type: 'boolean' },
        },
    });
    if (values.help) {
        console.log(help);
        return;
    }
    const section = z.uuid().safeParse(values.section);
    if (!section.success || positionals.length !== 1)
        throw new TransferProblem(help);
    const id = section.data.toLowerCase();
    if (positionals[0] === 'import' && values.input && !values.output) {
        if (id === defaultKnowledgeSection)
            throw new TransferProblem('Use a new private section ID');
        const mapping: unknown = values.mapping
            ? JSON.parse(await readFile(values.mapping, 'utf8'))
            : {};
        const { report, items, files } = await planImport(
            values.input,
            id,
            mapping,
        );
        if (!values.apply) {
            console.log(
                JSON.stringify({ mode: 'dry-run', section: id, ...report }),
            );
            return;
        }
        const { owner, name } = values;
        if (!owner?.trim() || !name?.trim()) throw new TransferProblem(help);
        const { importKnowledgeBatch } = await transferRepo();
        const result = await importKnowledgeBatch({
            section: { id, name: name.trim(), ownerId: owner },
            items,
            files,
        });
        console.log(
            JSON.stringify({
                mode: 'apply',
                section: id,
                ...report,
                ...result,
            }),
        );
        return;
    }
    if (
        positionals[0] === 'export' &&
        values.output &&
        !values.input &&
        !values.apply &&
        !values.mapping &&
        !values.owner &&
        !values.name
    ) {
        const { exportKnowledgeSection } = await transferRepo();
        const result = await writeExport(
            values.output,
            await exportKnowledgeSection(id),
        );
        console.log(JSON.stringify({ mode: 'export', section: id, ...result }));
        return;
    }
    throw new TransferProblem(help);
}

try {
    await main();
} catch (error) {
    // Avoid logging input values, file names, raw database or object store errors.
    if (error instanceof TransferProblem)
        console.error(
            JSON.stringify({
                error: error.message,
                source: error.source,
                row: error.row,
            }),
        );
    else if (error instanceof KnowledgeError) console.error(error.message);
    else if (error instanceof z.ZodError || error instanceof SyntaxError)
        console.error('Invalid mapping or input.');
    else
        console.error(
            'Transfer failed. Check arguments, directories, database and private file storage.',
        );
    process.exitCode = 1;
} finally {
    await closeStorage?.();
}
