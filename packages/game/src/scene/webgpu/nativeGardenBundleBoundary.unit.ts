import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import packageManifest from '../../../package.json' with { type: 'json' };

const packageRoot = fileURLToPath(new URL('../../../', import.meta.url));
// Everything an app can import, except what it only loads on demand.
const entryPaths = Object.values(packageManifest.exports);
// drei's root entry imports Three's WebGPU build; `/legacy` does not.
const nativeRuntime =
    /^(three\/(webgpu|tsl|.*\/webgpu\/.*)|@react-three\/drei(\/webgpu)?)$/;

function resolveSource(fromPath: string, specifier: string) {
    const base = resolve(dirname(fromPath), specifier);
    return [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find(
        (path) => /\.tsx?$/.test(path) && existsSync(path),
    );
}

function staticImports(source: string) {
    const statements = source.matchAll(
        /^(?:import|export)\s+(?!type\b)(?:([^;'"]*?)\s+from\s+)?['"]([^'"]+)['"];/gm,
    );
    return [...statements].flatMap(([, names = '', specifier]) => {
        const named = names.match(/^\{([\s\S]*)\}$/)?.[1]?.split(',');
        const typesOnly = named?.every(
            (name) => !name.trim() || name.trim().startsWith('type '),
        );
        return typesOnly || !specifier ? [] : [specifier];
    });
}

test('the WebGL garden never imports the native WebGPU renderer', () => {
    const importers = new Map(
        entryPaths.map((path) => [join(packageRoot, path), '']),
    );
    const violations: string[] = [];

    for (const [path, importer] of importers) {
        for (const specifier of staticImports(readFileSync(path, 'utf8'))) {
            if (nativeRuntime.test(specifier)) {
                const file = relative(packageRoot, path);
                violations.push(`${importer} > ${file} imports ${specifier}`);
            }
            const source = specifier.startsWith('.')
                ? resolveSource(path, specifier)
                : undefined;
            if (source && !importers.has(source)) {
                importers.set(source, relative(packageRoot, path));
            }
        }
    }

    assert.ok(importers.size > 500, 'expected to inspect the whole scene');
    assert.deepEqual(
        violations,
        [],
        'Reach native materials through nativeGarden() and drei through its /legacy entry.',
    );
});
