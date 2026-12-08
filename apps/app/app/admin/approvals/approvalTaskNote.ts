// AI plant status requests store a multi-line note. The row already shows the
// field and status change, so only the evidence stays inline; the rest of the
// note opens on demand.
const evidencePrefix = 'Dokaz:';
const repeatedPrefixes = ['Polje:', 'Promjena:'];

export function splitApprovalTaskNote(note: string | null | undefined) {
    const lines = (note ?? '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
    const evidenceIndex = lines.findIndex((line) =>
        line.startsWith(evidencePrefix),
    );
    if (evidenceIndex < 0) {
        return { summary: lines.join('\n'), details: [] };
    }

    return {
        summary: lines.slice(evidenceIndex).join('\n'),
        details: lines
            .slice(0, evidenceIndex)
            .filter(
                (line) =>
                    !repeatedPrefixes.some((prefix) => line.startsWith(prefix)),
            ),
    };
}
