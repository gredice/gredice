import assert from 'node:assert/strict';
import { globSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import parser from 'next/dist/compiled/babel/parser.js';

const app = new URL('../../', import.meta.url);

// Anyone can call a Server Action whose ID is in a public script, so each one
// checks access itself. List an exception here with the reason it needs none.
const publicActions = {
    'app/(actions)/sharedActions.ts invalidatePage':
        'Runs during sign-in and only refreshes the page.',
};

const modules = new Map();
const verdicts = new Map();

function parse(source, plugins) {
    return parser.parse(source, { sourceType: 'module', plugins }).program;
}

function load(href) {
    if (!modules.has(href)) {
        const plugins = href.endsWith('.tsx')
            ? ['typescript', 'jsx']
            : ['typescript'];
        modules.set(href, parse(readFileSync(new URL(href), 'utf8'), plugins));
    }
    return modules.get(href);
}

function children(node) {
    return Object.values(node)
        .flat()
        .filter((value) => typeof value?.type === 'string');
}

function isFunction(node) {
    return /(Function(Declaration|Expression)|Method)$/.test(node.type);
}

function isServer(block) {
    return block?.directives?.some(({ value }) => value.value === 'use server');
}

// The declaration behind a top-level name, followed through relative imports.
function resolve(name, href) {
    for (const node of load(href).body) {
        if (node.type === 'ImportDeclaration') {
            const { imported } =
                node.specifiers.find(({ local }) => local.name === name) ?? {};
            if (!imported) continue;
            if (!node.source.value.startsWith('.')) return;
            const file = ['', '.ts', '.tsx']
                .map((suffix) => new URL(node.source.value + suffix, href))
                .find((url) =>
                    statSync(url, { throwIfNoEntry: false })?.isFile(),
                );
            return file && resolve(imported.name, file.href);
        }
        const declaration = node.declaration ?? node;
        const found =
            declaration.type === 'FunctionDeclaration'
                ? declaration.id?.name === name && declaration
                : declaration.declarations?.find(({ id }) => id.name === name)
                      ?.init;
        if (found) return { node: found, href };
    }
}

// Whether a function can carry on without a check that sits inside this node.
function canSkip({ type, handler }) {
    if (type === 'TryStatement') {
        // A catch that does not leave the function swallows the refusal.
        const last = handler?.body.body.at(-1)?.type;
        return (
            handler && last !== 'ReturnStatement' && last !== 'ThrowStatement'
        );
    }
    return /^((If|Switch|For\w*|While|DoWhile)Statement|(Conditional|Logical)Expression|CatchClause)$/.test(
        type,
    );
}

// The first thing a function waits for: an awaited value or a returned call.
// Nested functions are left out because they only run when something calls them.
function firstWait(node) {
    for (const child of children(node)) {
        const wait = isFunction(child) ? undefined : firstWait(child);
        if (wait) return canSkip(node) ? node : wait;
    }
    const { type, argument } = node;
    if (
        type === 'AwaitExpression' ||
        (type === 'ReturnStatement' && argument?.type === 'CallExpression')
    ) {
        return argument;
    }
}

// Whether the first thing this waits for is auth() or withAuth(), directly,
// through a helper, or in a callback such as cache(async () => { … }).
function waitsForCheck(node, href) {
    if (!verdicts.has(node)) {
        verdicts.set(node, false); // Stops helpers that call each other.
        verdicts.set(node, findCheck(node, href));
    }
    return verdicts.get(node);
}

function findCheck(node, href) {
    if (!node) return false;
    if (node.type === 'Identifier') {
        const target = resolve(node.name, href);
        return Boolean(target) && waitsForCheck(target.node, target.href);
    }
    if (node.type === 'CallExpression') {
        const callbacks = node.arguments.filter(
            (value) => isFunction(value) || value.type === 'Identifier',
        );
        return [node.callee, ...callbacks].some((value) =>
            waitsForCheck(value, href),
        );
    }
    return (
        isFunction(node) &&
        waitsForCheck(firstWait(node.body) ?? node.body, href)
    );
}

function exportedActions(program) {
    const actions = [];
    for (const node of program.body) {
        const { type, exportKind, declaration, specifiers } = node;
        if (!type.startsWith('Export') || exportKind === 'type') continue;
        if (declaration?.declarations) {
            for (const { id, init } of declaration.declarations) {
                actions.push([id.name, init]);
            }
        } else if (specifiers?.length) {
            for (const { exported, local } of specifiers) {
                actions.push([exported.name, local]);
            }
        } else {
            actions.push([declaration?.id?.name ?? type, declaration]);
        }
    }
    return actions;
}

function inlineActions(node) {
    const actions = children(node).flatMap(inlineActions);
    if (isFunction(node) && isServer(node.body)) {
        actions.push([node.id?.name ?? `line ${node.loc.start.line}`, node]);
    }
    return actions;
}

function uncheckedActions(href) {
    const program = load(href);
    const actions = inlineActions(program);
    if (isServer(program)) actions.push(...exportedActions(program));
    return actions
        .filter(([, node]) => !waitsForCheck(node, href))
        .map(([name]) => name);
}

// These two are the check. Everything else is judged by what it waits for.
for (const name of ['auth', 'withAuth']) {
    const { href } = new URL('./auth.ts', import.meta.url);
    verdicts.set(resolve(name, href).node, true);
}

test('every server action waits for an access check first', () => {
    const unchecked = globSync('**/*.{ts,tsx}', {
        cwd: app,
        exclude: ['node_modules', '.next'],
    }).flatMap((file) => {
        const url = new URL(file, app);
        if (!readFileSync(url, 'utf8').includes('use server')) return [];
        return uncheckedActions(url.href).map((name) => `${file} ${name}`);
    });

    // Also fails when an exception is gone or has gained a check.
    assert.deepEqual(unchecked.sort(), Object.keys(publicActions).sort());
});

test('an access check counts only when it cannot be skipped', () => {
    const { href } = new URL('./example.ts', import.meta.url);
    const check = "await auth(['admin']);";
    const uncheckedIn = (source) => {
        modules.set(href, parse(source, ['typescript']));
        return uncheckedActions(href);
    };
    const uncheckedExports = (source) =>
        uncheckedIn(`'use server'; import { auth } from './auth'; ${source}`);

    for (const source of [
        `export async function action() { ${check} await save(); }`,
        `export const action = cache(async () => { ${check} return load(); });`,
        `export async function action() { return run(() => helper()); }
         async function helper() { ${check} }`,
        `export async function action() {
             try { ${check} } catch { return; }
             await save();
         }`,
    ]) {
        assert.deepEqual(uncheckedExports(source), [], source);
    }

    for (const source of [
        'export async function action() { return load(); }',
        'export const action = cache(async () => load());',
        "export async function action() { auth(['admin']); await save(); }",
        `export async function action() { await save(); ${check} }`,
        `export async function action(id) { if (id) ${check} await save(); }`,
        `export async function action() {
             try { ${check} } catch {}
             await save();
         }`,
        `export { action } from './actions';`,
    ]) {
        assert.deepEqual(uncheckedExports(source), ['action'], source);
    }

    // The check in a page does not guard the actions declared inside it.
    assert.deepEqual(
        uncheckedIn(`import { auth } from './auth';
            export default async function Page() {
                ${check}
                async function action() { 'use server'; await save(); }
            }`),
        ['action'],
    );
});
