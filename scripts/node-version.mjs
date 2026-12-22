import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The cloud bootstrap runs before Corepack or any workspace dependencies exist.
export const minimumNode = readFileSync(
    new URL('../.nvmrc', import.meta.url),
    'utf8',
).trim();
const [requiredMajor, requiredMinor, requiredPatch] = minimumNode.split('.').map(Number);

export function isSupportedNode(version) {
    if (!/^\d+\.\d+\.\d+$/.test(version)) return false;
    const [major, minor, patch] = version.split('.').map(Number);
    return (
        major === requiredMajor &&
        (minor > requiredMinor || (minor === requiredMinor && patch >= requiredPatch))
    );
}

if (process.argv[1] === fileURLToPath(import.meta.url) && !isSupportedNode(process.versions.node)) {
    process.exitCode = 1;
}
