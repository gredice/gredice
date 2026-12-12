import { posix } from 'node:path';
import { parse } from 'csv-parse/sync';
import { v5 } from 'uuid';
import type {
    KnowledgeFields,
    KnowledgeInput,
    KnowledgeKind,
} from '../../src/knowledge';
import { validateDocument } from '../../src/repositories/knowledgeValidation';
import { findId, importMapping, recordFields, TransferProblem } from './fields';
import { inspectExport, sha } from './files';
import { notionMarkdown, rewriteLinks } from './markdown';

type Source = {
    key: string;
    path: string;
    title: string;
    kind: KnowledgeKind;
    body: string;
    parent?: string;
    databasePath?: string;
    row?: number;
    properties?: Record<string, string>;
};

function label(text: string) {
    return text
        .trim()
        .normalize('NFC')
        .replace(/\\([\\[\]*_])/g, '$1')
        .replace(/^(Untitled|Bez naslova)$/i, '');
}
function sourceName(path: string) {
    const { name, ext } = posix.parse(path);
    return ext.toLowerCase() === '.csv' ? name.replace(/_all$/i, '') : name;
}
function resolveFile(path: string, href: string) {
    let target = href.split(/[?#]/)[0];
    try {
        target = decodeURIComponent(target);
    } catch {
        return;
    }
    const key = posix.join(posix.dirname(path), target).normalize('NFC');
    if (
        key.startsWith('../') ||
        posix.isAbsolute(target) ||
        target.includes('\\')
    )
        return;
    return key;
}

// Database row exports repeat properties in a paragraph before the actual
// notes. Only drop it when all lines match the preserved CSV properties.
function rowNotes(body: string, properties: Source['properties']) {
    if (!properties || !body) return body;
    const header = body.split(/\n\s*\n/, 1)[0].trimEnd();
    const matches = header.split(/\n(?=[^:\n]+: )/).every((line) => {
        const separator = line.indexOf(': ');
        if (separator <= 0) return false;
        const cell = properties[line.slice(0, separator)];
        if (!cell) return false;
        const value = line.slice(separator + 2).trim();
        if (cell.trim() === value) return true;
        // CSV and Markdown use different relative paths and extensions.
        const relation = (text: string) =>
            text.replace(/\(([^\n]*?)([a-f\d]{32})\.(?:csv|md)\)/gi, '($2)');
        return relation(cell.trim()) === relation(value);
    });
    return matches ? body.slice(header.length).trimStart() : body;
}

function readTable(source: Source) {
    let table: string[][];
    try {
        table = parse(source.body, { bom: true, skip_empty_lines: true });
    } catch {
        throw new TransferProblem('Malformed CSV', source.key);
    }
    const [columns, ...rows] = table;
    if (
        !columns ||
        new Set(columns).size !== columns.length ||
        columns.some(
            (c) => !c || ['__proto__', 'prototype', 'constructor'].includes(c),
        )
    )
        throw new TransferProblem(
            'Missing, duplicate or unsafe column names',
            source.key,
        );
    return {
        columns,
        rows: rows.map((values) =>
            Object.fromEntries(columns.map((name, i) => [name, values[i]])),
        ),
    };
}

export async function planImport(
    root: string,
    sectionId: string,
    config: unknown = {},
) {
    const mapping = importMapping.parse(config);
    const { sources, assets } = await inspectExport(root, sectionId);
    if (!sources.size) throw new TransferProblem('No Markdown or CSV found');
    const warnings: { code: string; source: string; row?: number }[] = [];
    const documents = new Map<string, Source>();
    const tables = new Map<string, Source>();
    const mappedTables = new Set(Object.keys(mapping.databases));
    const byPath = new Map<string, string>();
    const folders = new Map<string, Set<string>>();
    const id = (key: string) => v5(`notion/${key}`, sectionId);
    const warn = (code: string, source: Source) =>
        warnings.push({ code, source: source.key, row: source.row });
    for (const [path, content] of sources) {
        const csv = path.toLowerCase().endsWith('.csv');
        const stem = sourceName(path);
        const suffix = stem.match(
            /[a-f\d]{8}-?[a-f\d]{4}-?[a-f\d]{4}-?[a-f\d]{4}-?[a-f\d]{12}$/i,
        )?.[0];
        const key =
            suffix?.toLowerCase().replaceAll('-', '') ??
            v5(
                `path/${posix.join(posix.dirname(path), stem)}.${csv ? 'csv' : 'md'}`,
                sectionId,
            ).replaceAll('-', '');
        const name = suffix ? stem.slice(0, -suffix.length).trim() : stem;
        const title = csv ? name : (content.match(/^# (.*)/)?.[1] ?? name);
        const source: Source = {
            key,
            path,
            title,
            body: content,
            kind: csv ? 'archive' : 'page',
        };
        if (!suffix) warn('path-derived-id', source);
        const canonical = mapping.views[key] ?? key;
        byPath.set(path, canonical);
        for (const folder of [stem, name]) {
            if (!folder) continue;
            const dir = posix.join(posix.dirname(path), folder);
            const ids = folders.get(dir) ?? new Set<string>();
            ids.add(canonical);
            folders.set(dir, ids);
        }
        if (mapping.views[key]) {
            if (!csv)
                throw new TransferProblem(
                    'Only CSV views may alias a database',
                    key,
                );
            mappedTables.add(canonical);
            continue;
        }
        const previous = documents.get(key);
        if (previous) {
            // Notion may emit the visible view plus a parallel complete CSV.
            if (
                !csv ||
                !tables.has(key) ||
                sourceName(previous.path) !== stem ||
                posix.dirname(previous.path) !== posix.dirname(path) ||
                !/_all\.csv$/i.test(path)
            )
                throw new TransferProblem('Conflicting source ID', key);
            if (readTable(source).rows.length < readTable(previous).rows.length)
                throw new TransferProblem(
                    'Full table has fewer rows than view',
                    key,
                );
            warn('using-full-table', source);
        }
        documents.set(key, source);
        if (csv) tables.set(key, source);
    }
    for (const key of mappedTables) {
        if (!tables.has(key))
            throw new TransferProblem('Mapped database missing', key);
    }
    for (const source of documents.values()) {
        const folder = posix.dirname(source.path);
        if (folder === '.') continue;
        const parents = folders.get(folder);
        if (parents?.size === 1) source.parent = [...parents][0];
        else warn('unresolved-folder', source);
    }

    const counts: { source: string; kind: KnowledgeKind; rows: number }[] = [];
    for (const table of tables.values()) {
        const { columns, rows } = readTable(table);
        const setup = mapping.databases[table.key];
        const kind = setup?.kind ?? 'archive';
        counts.push({ source: table.key, kind, rows: rows.length });
        const expected =
            kind === 'social'
                ? 'Post name'
                : kind === 'project'
                  ? 'Project name'
                  : undefined;
        const titleKey =
            setup?.titleColumn ??
            expected ??
            ['Name', 'Naziv', 'Asset name', 'Title'].find((c) =>
                columns.includes(c),
            ) ??
            columns[0];
        if (
            !columns.includes(titleKey) ||
            (kind !== 'archive' && !columns.includes('Status'))
        )
            throw new TransferProblem(
                'Missing required database columns',
                table.key,
            );
        const children = [...documents.values()].filter(
            (s) => s.parent === table.key && s.kind === 'page',
        );
        if (
            setup &&
            Object.keys(setup.rowIds).some((n) => Number(n) > rows.length)
        )
            throw new TransferProblem(
                'Row mapping exceeds table length',
                table.key,
            );
        const childrenByTitle = Map.groupBy(children, (c) => label(c.title));
        const assigned = new Set<string>();
        const titleCount = new Map<string, number>();
        const occurrence = new Map<string, number>();
        for (const row of rows) {
            const title = label(row[titleKey]);
            titleCount.set(title, (titleCount.get(title) ?? 0) + 1);
        }
        const projectParents = new Map<string, string>();
        for (const [index, props] of rows.entries()) {
            const row = index + 1;
            const name = props[titleKey];
            const title = label(name);
            const ordinal = occurrence.get(title) ?? 0;
            occurrence.set(title, ordinal + 1);
            const explicit =
                setup?.rowIds[row] ??
                findId(props['Notion ID'] || props['Page ID'] || '') ??
                byPath.get(resolveFile(table.path, title) ?? '');
            const matches = childrenByTitle.get(title) ?? [];
            if (
                !explicit &&
                matches.length > 0 &&
                (matches.length !== 1 || titleCount.get(title) !== 1)
            )
                throw new TransferProblem(
                    'Ambiguous row body. Provide rowIds in mapping',
                    table.key,
                    row,
                );
            let key = explicit ?? matches[0]?.key;
            if (!key) {
                // Plain CSV lacks page IDs. Keep untitled and repeated rows distinct.
                key = v5(
                    JSON.stringify([table.key, title, ordinal]),
                    sectionId,
                ).replaceAll('-', '');
                warnings.push({
                    code: 'derived-row-id',
                    source: table.key,
                    row,
                });
            }
            const existing = documents.get(key);
            if (existing && (!children.includes(existing) || assigned.has(key)))
                throw new TransferProblem(
                    'Duplicate or unrelated row ID',
                    table.key,
                    row,
                );
            const record: Source = {
                key,
                path: existing?.path ?? table.path,
                body: existing?.body ?? '',
                title:
                    existing && label(existing.title)
                        ? existing.title
                        : title || `${table.title} · ${row}`,
                kind,
                properties: props,
                databasePath: table.path,
                parent: kind === 'archive' ? table.key : undefined,
                row,
            };
            assigned.add(key);
            documents.set(key, record);
            if (kind === 'project' && props['Parent task'])
                projectParents.set(key, props['Parent task']);
        }
        for (const child of children) {
            if (assigned.has(child.key)) continue;
            child.kind = 'archive';
            warn('unpaired-row-body', child);
        }
        for (const [key, relation] of projectParents) {
            const record = documents.get(key);
            if (!record) continue;
            let target = findId(relation);
            if (!target) {
                const matches = [...assigned].filter(
                    (id) =>
                        label(documents.get(id)?.title ?? '') ===
                        label(relation),
                );
                if (matches.length === 1) target = matches[0];
            }
            if (target && assigned.has(target)) record.parent = target;
            else warn('unresolved-project-parent', record);
        }
        table.body =
            kind === 'project'
                ? '[Projekti](/admin/projects)'
                : kind === 'social'
                  ? '[Planer objava](/admin/social-planner)'
                  : '';
    }

    const used = new Set<string>();
    const items = [...documents.values()].map((source, position) => {
        const localWarn = (code: string) => warn(code, source);
        const lineage = new Set([source.key]);
        for (
            let parent = source.parent;
            parent;
            parent = documents.get(parent)?.parent
        ) {
            if (lineage.has(parent))
                throw new TransferProblem('Cyclic hierarchy', source.key);
            lineage.add(parent);
        }
        const media = new Set<string>();
        function target(url: string, base = source.path) {
            if (!url || url.startsWith('#')) return;
            let key: string | undefined;
            if (/^https?:\/\//i.test(url) && URL.canParse(url)) {
                const link = new URL(url);
                if (!/(^|\.)notion\.(so|site|com)$/i.test(link.hostname))
                    return;
                if (link.pathname === '/' && !link.search && !link.hash) return;
                key = findId(link.pathname);
            } else {
                if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(url)) return;
                const path = resolveFile(base, url);
                const file = path && assets.get(path);
                if (file) {
                    used.add(file.id);
                    if (
                        file.mime.startsWith('image/') ||
                        file.mime.startsWith('video/')
                    )
                        media.add(file.id);
                    return `/api/knowledge/files/${file.id}`;
                }
                key =
                    path && (byPath.get(path) ?? findId(posix.basename(path)));
            }
            if (key) key = mapping.views[key] ?? key;
            if (key && documents.has(key))
                return `/knowledge/${id(key)}${url.match(/#[a-zA-Z0-9_-]+$/)?.[0] ?? ''}`;
            localWarn('unresolved-link');
        }
        const title =
            source.title.trim() || `Bez naslova · ${source.key.slice(0, 8)}`;
        const markdown = rowNotes(
            source.body.replace(/^# [^\n]*\n?/, '').trimStart(),
            source.properties,
        );
        let body = tables.has(source.key)
            ? markdown
            : rewriteLinks(notionMarkdown(markdown), target, localWarn);
        const fields: KnowledgeFields = source.properties
            ? recordFields(source.kind, source.properties, localWarn)
            : {};
        // CSV file and relation cells may be the only reference to a file or
        // another row. Retain the source text and expose the local links too.
        if (source.databasePath && source.properties) {
            const links = new Set<string>();
            for (const [column, value] of Object.entries(source.properties)) {
                const references = Array.from(
                    value.matchAll(/\(([^\n]*?[a-f\d]{32}\.(?:md|csv))\)/gi),
                    (match) => match[1],
                );
                for (const part of [...value.split(/,\s+/), ...references]) {
                    const ref = part.trim().replace(/^.* \(([^()]+)\)$/, '$1');
                    const path = resolveFile(source.databasePath, ref);
                    if (
                        !(path && (assets.has(path) || byPath.has(path))) &&
                        !(/\.(md|csv)$/i.test(ref) && findId(ref)) &&
                        !/^https?:\/\//i.test(ref)
                    )
                        continue;
                    const url = target(ref, source.databasePath);
                    if (
                        !url ||
                        url === `/knowledge/${id(source.key)}` ||
                        body.includes(url)
                    )
                        continue;
                    const text = column.replace(/[[\]\\\r\n]/g, ' ');
                    links.add(`- [${text}](${url})`);
                }
            }
            if (links.size)
                body = [body, [...links].join('\n')]
                    .filter(Boolean)
                    .join('\n\n');
        }
        if (source.kind === 'social') fields.media = [...media];
        if (title.length > 512) localWarn('shortened-title');
        const input: KnowledgeInput = {
            title: title.slice(0, 512).replace(/[\uD800-\uDBFF]$/, ''),
            kind: source.kind,
            sectionId,
            parentId: source.parent ? id(source.parent) : null,
            position: source.row ?? position,
            body: title.length > 512 ? `${title}\n\n${body}` : body,
            tags: [
                ...new Set(
                    (source.properties?.Tagovi ?? source.properties?.Tags ?? '')
                        .split(',')
                        .map((tag) => tag.trim())
                        .filter(Boolean),
                ),
            ],
            fields,
        };
        try {
            validateDocument(input);
        } catch {
            throw new TransferProblem(
                'Record exceeds document limits or has invalid fields',
                source.key,
                source.row,
            );
        }
        return {
            ...input,
            id: id(source.key),
            sourceId: source.key,
            sourceHash: sha(JSON.stringify({ ...input, position: undefined })),
        };
    });
    const files = [...assets.values()];
    for (const file of files)
        if (!used.has(file.id))
            warnings.push({ code: 'unreferenced-file', source: file.id });
    return {
        items,
        files,
        report: {
            items: items.length,
            databases: counts,
            files: files.length,
            warnings,
        },
    };
}
