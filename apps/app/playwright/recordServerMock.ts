import { useEffect, useState } from 'react';

const loadedVersion = '2026-12-26T09:00:00.125Z';

/** The record as the server has it. A test changes it through `data-*`. */
function storedRecord() {
    const { recordStatus, recordVersion } = document.documentElement.dataset;
    return { status: recordStatus, version: recordVersion ?? loadedVersion };
}

type Values = Record<string, unknown>;

/** Whether the stored record already has these values. */
export function holdsValues(stored: Values, values: Values) {
    return Object.entries(values).every(
        ([name, value]) =>
            JSON.stringify(value) === JSON.stringify(stored[name]),
    );
}

/**
 * The server behind one open record. It lists every save on the page. On
 * <html> a test sets `data-record-version` for a change by somebody else,
 * `data-save-waits` to answer only after a "save-answered" event,
 * `data-save-refused` for an error, `data-save-breaks` for a save that never
 * arrives and `data-save-answer-lost` for one that is stored without an answer.
 */
export async function saveRecord(
    save: {
        name: string;
        values: Values;
        version: unknown;
        status?: string;
    },
    /** Asked about a save over an older version, as after a lost answer. */
    isStored = (stored: Values) => holdsValues(stored, save.values),
): Promise<{ updatedAt: string } | { error: string } | { hasConflict: true }> {
    const { dataset } = document.documentElement;
    dataset.saves = JSON.stringify([
        ...JSON.parse(dataset.saves ?? '[]'),
        save,
    ]);

    if (dataset.saveWaits) {
        await new Promise((resolve) => {
            window.addEventListener('save-answered', resolve, { once: true });
        });
    }
    if (dataset.saveBreaks) throw new TypeError('Failed to fetch');
    if (dataset.saveRefused) return { error: dataset.saveRefused };

    const { version } = storedRecord();
    const stored: Values = JSON.parse(dataset.recordValues ?? '{}');
    if (save.version === version) {
        dataset.recordVersion = new Date(
            Date.parse(version) + 1000,
        ).toISOString();
        dataset.recordValues = JSON.stringify({ ...stored, ...save.values });
        dataset.versionOfThisTab = dataset.recordVersion;
        if (save.status) dataset.recordStatus = save.status;
        if (dataset.saveAnswerLost) throw new TypeError('Failed to fetch');
    } else if (version !== dataset.versionOfThisTab || !isStored(stored)) {
        return { hasConflict: true };
    }

    // The real actions refresh the open page too.
    window.dispatchEvent(new Event('record-refreshed'));
    return { updatedAt: storedRecord().version };
}

/** The record as the last refresh of the page brought it. */
export function useRefreshedRecord() {
    const [record, setRecord] = useState(storedRecord);

    useEffect(() => {
        const refresh = () => setRecord(storedRecord());
        window.addEventListener('record-refreshed', refresh);
        return () => window.removeEventListener('record-refreshed', refresh);
    }, []);

    return record;
}
