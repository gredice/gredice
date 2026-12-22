import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import parser from 'next/dist/compiled/babel/parser.js';

const admin = new URL('../../app/admin/', import.meta.url);

test('every admin page and layout awaits admin authorization first', () => {
    const files = globSync('**/{page,layout}.tsx', { cwd: admin });
    assert.ok(files.includes('page.tsx') && files.includes('layout.tsx'));

    for (const file of files) {
        const url = new URL(file, admin);
        const { program } = parser.parse(readFileSync(url, 'utf8'), {
            sourceType: 'module',
            plugins: ['typescript', 'jsx'],
        });
        const authImport = program.body.find(
            (node) =>
                node.type === 'ImportDeclaration' &&
                new URL(node.source.value, url).href ===
                    new URL('./auth', import.meta.url).href,
        );
        assert.ok(
            authImport?.specifiers.some(
                (spec) =>
                    spec.imported?.name === 'auth' &&
                    spec.local.name === 'auth',
            ),
            file,
        );

        // An auth call in a nested Server Action cannot guard the page render.
        const entry = program.body.find(
            (node) => node.type === 'ExportDefaultDeclaration',
        )?.declaration;
        const first = entry?.body?.body?.[0];
        const expression =
            first?.type === 'VariableDeclaration'
                ? first.declarations[0].init
                : first?.expression;
        assert.equal(expression?.type, 'AwaitExpression', file);
        const call = expression.argument;
        assert.equal(call.type, 'CallExpression', file);
        assert.equal(call.callee.name, 'auth', file);
        assert.deepEqual(
            call.arguments[0].elements?.map((role) => role.value),
            ['admin'],
            file,
        );
    }
});
