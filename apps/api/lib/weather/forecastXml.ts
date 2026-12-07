import { SaxesParser } from 'saxes';

type Field = 't_2m' | 'simbol' | 'vjetar' | 'oborina';

export type ForecastSourceEntry = {
    date?: string;
    hour?: string;
    fields: Partial<Record<Field, string>>;
};

function isField(tag: string): tag is Field {
    return (
        tag === 't_2m' ||
        tag === 'simbol' ||
        tag === 'vjetar' ||
        tag === 'oborina'
    );
}

function normalizeCity(value: string | undefined) {
    return (value ?? '').trim().replaceAll('_', ' ').toLocaleUpperCase('hr-HR');
}

// Keep the issue timestamp and the first Bjelovar forecast only. The feed
// also contains forecasts for hundreds of other locations.
export function createBjelovarForecastReader() {
    const parser = new SaxesParser<{ xmlns: false; position: false }>({
        xmlns: false,
        position: false,
    });
    const entries: ForecastSourceEntry[] = [];
    let depth = 0;
    let forecastRoot = false;
    let matchingCity = false;
    let foundCity = false;
    let entry: ForecastSourceEntry | undefined;
    let issue: string | undefined;
    let text: { depth: number; value: string; field?: Field } | undefined;

    parser.on('opentag', ({ name, attributes }) => {
        depth++;
        if (text?.field && depth > text.depth) {
            throw new Error('DHMZ forecast field contains an element');
        }
        if (depth === 1) {
            forecastRoot = name === 'sedamdana' || name === 'sedmodnevna_aliec';
        } else if (forecastRoot && depth === 2) {
            if (name === 'izmjena' && issue === undefined) {
                text = { depth, value: '' };
            } else if (name === 'grad' && !foundCity) {
                const code = normalizeCity(attributes.code);
                matchingCity =
                    code === '14253' ||
                    code === 'BJELOVAR' ||
                    normalizeCity(attributes.ime) === 'BJELOVAR';
                foundCity = matchingCity;
            }
        } else if (matchingCity && depth === 3 && name === 'dan') {
            if (Object.keys(attributes).length === 0) {
                throw new Error('DHMZ forecast entry has no attributes');
            }
            entry = {
                date: attributes.datum,
                hour: attributes.sat,
                fields: {},
            };
        } else if (
            entry &&
            depth === 4 &&
            isField(name) &&
            entry.fields[name] === undefined
        ) {
            if (Object.keys(attributes).length > 0) {
                throw new Error('DHMZ forecast field contains attributes');
            }
            text = { depth, value: '', field: name };
        }
    });

    function collect(value: string) {
        if (text?.depth === depth) text.value += value;
    }

    parser.on('text', collect);
    parser.on('cdata', collect);
    parser.on('closetag', () => {
        if (text?.depth === depth) {
            if (text.field && entry) entry.fields[text.field] = text.value;
            else issue = text.value;
            text = undefined;
        }
        if (entry && depth === 3) {
            entries.push(entry);
            entry = undefined;
        }
        if (depth === 2) matchingCity = false;
        depth--;
    });

    return {
        write(chunk: string) {
            parser.write(chunk);
        },
        finish() {
            parser.close();
            if (!foundCity) throw new Error('Bjelovar forecast not found.');
            return { issue, entries };
        },
    };
}
