// Keeps the Storybook sidebar organized. Every story file's meta title must be
// `<packages|apps>/<workspace>/<Category>[/<Subcategory>]/<Leaf>`, and the
// file must live at `stories/` + that title without spaces + `.stories.tsx`.
// MDX pages follow the same rule (`.mdx`), except `Overview/...` pages, which
// live in the stories root. Helper files must sit next to a story.
// See stories/Introduction.mdx.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCsf } from 'storybook/internal/csf-tools';

const appRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
);
const repoRoot = path.resolve(appRoot, '../..');
const storiesRoot = path.join(appRoot, 'stories');

const GROUP = '[A-Z][A-Za-z0-9]*(?: [A-Z][A-Za-z0-9]*)*';
const LEAF = '[A-Z][A-Za-z0-9]*';
const TITLE = new RegExp(
    `^((?:packages|apps)/[a-z0-9-]+)/${GROUP}(?:/${GROUP})?/${LEAF}$`,
);
const TITLE_RULE =
    '<packages|apps>/<workspace>/<Title Case Category>[/<Subcategory>]/<PascalCaseLeaf>';
const MDX_COMMENT = /\{\s*\/\*[\s\S]*?\*\/\s*\}/g;
const MDX_META_TITLE = /<Meta\b[^>]*\btitle=(["'])([^"']+)\1/;
const MDX_META_OF = /<Meta\b[^>]*\bof=\{/;

const NO_TITLE = 'no-title';

const isStoryFile = (file) => /\.stories\.tsx?$/.test(file);

function listFiles(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const fullPath = path.join(dir, entry.name);
        return entry.isDirectory() ? listFiles(fullPath) : [fullPath];
    });
}

// Storybook's own CSF parser, so comments and nested `title` args do not
// count as the meta title.
function readStoryTitle(file) {
    try {
        const csf = loadCsf(readFileSync(file, 'utf8'), {
            fileName: file,
            makeTitle: (title) => title ?? NO_TITLE,
        }).parse();
        const title = csf.meta.title;
        return title === NO_TITLE ? { error: 'set meta.title' } : { title };
    } catch (error) {
        return { error: String(error.message).split('\n')[0] };
    }
}

const problems = [];
const titles = new Map();
const groupSpellings = new Map();
const storyDirs = new Set();
const files = listFiles(storiesRoot);

function checkTitle(relativePath, title, extension) {
    const match = title.match(TITLE);
    if (!match) {
        problems.push(
            `${relativePath}: title "${title}" must be ${TITLE_RULE}`,
        );
        return;
    }
    if (!existsSync(path.join(repoRoot, match[1]))) {
        problems.push(`${relativePath}: "${match[1]}" is not a workspace`);
    }
    const expected = `stories/${title.replaceAll(' ', '')}${extension}`;
    if (relativePath !== expected) {
        problems.push(
            `${relativePath}: title "${title}" belongs in ${expected}`,
        );
    }
    // One folder must feed one sidebar group: `Data Display` and
    // `DataDisplay` would share a folder but show as two groups.
    const group = title.split('/').slice(0, -1).join('/');
    const folder = group.replaceAll(' ', '');
    const spelling = groupSpellings.get(folder);
    if (spelling && spelling.group !== group) {
        problems.push(
            `${relativePath}: group "${group}" is spelled "${spelling.group}" in ${spelling.file}`,
        );
    } else if (!spelling) {
        groupSpellings.set(folder, { group, file: relativePath });
    }
    if (titles.has(title)) {
        problems.push(
            `${relativePath}: title "${title}" is also used by ${titles.get(title)}`,
        );
    }
    titles.set(title, relativePath);
}

for (const file of files.filter(isStoryFile)) {
    const relativePath = path.relative(appRoot, file);
    storyDirs.add(path.dirname(file));
    const { title, error } = readStoryTitle(file);
    if (error || !title) {
        problems.push(
            `${relativePath}: no meta title (${error ?? 'set meta.title'})`,
        );
        continue;
    }
    checkTitle(relativePath, title, '.stories.tsx');
}

const mdxFiles = files.filter((f) => f.endsWith('.mdx'));
const attachedMdx = [];
for (const file of mdxFiles) {
    const relativePath = path.relative(appRoot, file);
    const source = readFileSync(file, 'utf8').replace(MDX_COMMENT, '');
    const title = source.match(MDX_META_TITLE)?.[2];
    if (title?.startsWith('Overview/')) {
        if (path.dirname(file) !== storiesRoot) {
            problems.push(
                `${relativePath}: Overview pages live in the stories folder root`,
            );
        }
    } else if (title) {
        checkTitle(relativePath, title, '.mdx');
    } else if (MDX_META_OF.test(source)) {
        attachedMdx.push(file);
    } else {
        problems.push(
            `${relativePath}: MDX needs <Meta title="..."> or <Meta of={...}>`,
        );
    }
}

for (const [title, relativePath] of titles) {
    const parts = title.split('/');
    for (let i = 3; i < parts.length; i++) {
        const group = parts.slice(0, i).join('/');
        if (titles.has(group)) {
            problems.push(
                `${relativePath}: group "${group}" is also a story (${titles.get(group)})`,
            );
        }
    }
}

const helpers = files.filter((f) => /\.tsx?$/.test(f) && !isStoryFile(f));
for (const file of [...helpers, ...attachedMdx]) {
    if (!storyDirs.has(path.dirname(file))) {
        problems.push(
            `${path.relative(appRoot, file)}: helper files belong next to the story that uses them`,
        );
    }
}

if (problems.length) {
    console.error(
        `Storybook layout check failed (${problems.length}):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
}
const storyCount = files.filter(isStoryFile).length;
console.log(
    `Storybook layout OK: ${storyCount} story files, ${mdxFiles.length} MDX pages.`,
);
