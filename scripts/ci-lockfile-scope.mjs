import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { posix } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { parseAllDocuments } from 'yaml';

const dependencyFields = ['dependencies', 'devDependencies', 'optionalDependencies'];
const storybookImports = ['apps/app', 'apps/farm', 'apps/garden', 'apps/news', 'apps/www'];

function parseLockfile(text) {
    const documents = parseAllDocuments(text);
    if (documents.some((document) => document.errors.length)) {
        throw new Error('Invalid pnpm lockfile');
    }
    const values = documents.map((document) => document.toJS());
    const lockfile = values.pop();
    if (lockfile?.lockfileVersion !== '9.0' || !lockfile.importers || !lockfile.packages || !lockfile.snapshots) {
        throw new Error('Unsupported pnpm lockfile format');
    }
    const { importers, packages, snapshots, ...settings } = lockfile;
    return { importers, packages, snapshots, settings, otherDocuments: values };
}

function changedKeys(before, after) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
        (key) => !isDeepStrictEqual(before[key], after[key]),
    );
}

function buildGraph(lockfile) {
    const dependents = new Map();
    const addEdge = (dependency, consumer) => {
        if (!dependents.has(dependency)) dependents.set(dependency, new Set());
        dependents.get(dependency).add(consumer);
    };

    for (const [consumer, entry] of Object.entries({ ...lockfile.importers, ...lockfile.snapshots })) {
        const workspace = Object.hasOwn(lockfile.importers, consumer);
        for (const field of dependencyFields) {
            for (const [name, value] of Object.entries(entry[field] ?? {})) {
                const reference = workspace ? value.version : value;
                if (typeof reference !== 'string') throw new Error(`Unknown dependency reference for ${name}`);

                if (workspace && reference.startsWith('link:')) {
                    const target = posix.normalize(posix.join(consumer, reference.slice(5)));
                    if (!Object.hasOwn(lockfile.importers, target)) throw new Error(`Unknown workspace ${target}`);
                    // This edge is the type-only API contract import in @gredice/client.
                    if (target === 'apps/api' && consumer === 'packages/client' && field === 'devDependencies') continue;
                    addEdge(target, consumer);
                } else {
                    // pnpm records aliases as package@version and ordinary edges as version.
                    const dependency = Object.hasOwn(lockfile.snapshots, `${name}@${reference}`)
                        ? `${name}@${reference}`
                        : reference;
                    if (!Object.hasOwn(lockfile.snapshots, dependency)) {
                        throw new Error(`Unknown snapshot ${name}@${reference}`);
                    }
                    addEdge(dependency, consumer);
                }
            }
        }
    }

    // Stories also import these applications by relative path through TS/Vite aliases.
    for (const source of storybookImports) addEdge(source, 'apps/storybook');
    return dependents;
}

function affectedWorkspaces(dependents, changed, importers) {
    const visited = new Set(changed);
    for (const dependency of visited) {
        for (const consumer of dependents.get(dependency) ?? []) visited.add(consumer);
    }
    return [...visited].filter((path) => Object.hasOwn(importers, path));
}

export function getLockfileScope(baseText, headText) {
    const base = parseLockfile(baseText);
    const head = parseLockfile(headText);
    if (!isDeepStrictEqual(base.settings, head.settings) || !isDeepStrictEqual(base.otherDocuments, head.otherDocuments)) {
        throw new Error('Shared pnpm lockfile settings changed');
    }

    const changedImporters = changedKeys(base.importers, head.importers);
    const changedPackages = new Set(changedKeys(base.packages, head.packages));
    const changedSnapshots = changedKeys(base.snapshots, head.snapshots);
    const metadataChanges = [...new Set([...Object.keys(base.snapshots), ...Object.keys(head.snapshots)])]
        .filter((snapshot) => changedPackages.has(snapshot.split('(')[0]));
    const changed = [...changedImporters, ...changedSnapshots, ...metadataChanges];
    const baseGraph = buildGraph(base);
    const headGraph = buildGraph(head);
    const workspaces = new Set([
        ...affectedWorkspaces(baseGraph, changed, base.importers),
        ...affectedWorkspaces(headGraph, changed, head.importers),
    ]);
    if (workspaces.has('.') || (workspaces.size === 0 && (changed.length || changedPackages.size))) {
        throw new Error('Changes affect shared or unclassified dependencies');
    }

    const typecheck = workspaces.has('apps/api')
        ? affectedWorkspaces(headGraph, ['packages/client'], head.importers)
            .filter((path) => path.startsWith('apps/') && !workspaces.has(path))
        : [];
    return { workspaces: [...workspaces].sort(), typecheck: typecheck.sort() };
}

if (import.meta.main) {
    const [base, head = 'HEAD'] = process.argv.slice(2);
    const readLockfile = (ref) => execFileSync('git', ['show', `${ref}:pnpm-lock.yaml`], {
        encoding: 'utf8',
        maxBuffer: 8 * 1024 * 1024,
    });
    const scope = getLockfileScope(readLockfile(base), readLockfile(head));
    console.log(JSON.stringify(scope));
    if (process.env.GITHUB_OUTPUT) {
        appendFileSync(process.env.GITHUB_OUTPUT, `workspaces=${JSON.stringify(scope.workspaces)}\ntypecheck=${JSON.stringify(scope.typecheck)}\n`);
    }
}
