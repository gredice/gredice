import { Readable } from 'node:stream';
import { spec } from 'node:test/reporters';

// Drop console output only after Node confirms an isolated file passed.
async function* results(source) {
    const output = new Map();
    for await (const event of source) {
        const { type, data } = event;
        if (type === 'test:pass' || type === 'test:start') continue;
        // The file on a console event can be relative. entryFile stays
        // absolute across console events and the matching file summary.
        if (
            data.entryFile &&
            (type === 'test:stdout' ||
                type === 'test:stderr' ||
                (type === 'test:diagnostic' && data.level === 'info'))
        ) {
            // stderr can arrive after the summary for a passing file.
            if (output.get(data.entryFile) === null) continue;
            const lines = output.get(data.entryFile) ?? [];
            lines.push(event);
            output.set(data.entryFile, lines);
            continue;
        }
        if (type === 'test:summary' && data.success) {
            output.set(data.entryFile, null);
        }
        yield event;
    }
    // Files that crash during import never send their own summary.
    for (const lines of output.values()) {
        if (lines) yield* lines;
    }
}

// Use Node's normal formatting for failures, diagnostics and totals.
export default async function* summary(source) {
    yield* Readable.from(results(source)).compose(new spec());
}
