import { parseNumberText } from '../../../../components/shared/attributes/typed/numberText';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A file may hold a nested value as it is or as the JSON text we store. */
function nestedValue(value: unknown): unknown {
    if (typeof value !== 'string') {
        return value;
    }

    try {
        return JSON.parse(value);
    } catch {
        return null;
    }
}

function plainText(value: unknown) {
    return typeof value === 'string' || typeof value === 'number'
        ? String(value)
        : null;
}

/**
 * The text to store for one value of an imported file, in the form that the
 * field editor and the public pages read, or what the value should have been.
 */
export function readImportedValue(
    dataType: string,
    value: unknown,
): { text: string } | { problem: string } {
    const [type] = dataType.split(/[:|]/, 1);
    const text = plainText(value);

    switch (type) {
        case 'ref': {
            const isId = text !== null && /^\s*0*[1-9]\d*\s*$/u.test(text);
            return isId && Number.isSafeInteger(Number(text))
                ? { text: String(Number(text)) }
                : { problem: 'mora biti broj povezanog zapisa, npr. 42' };
        }
        case 'number': {
            const number = text === null ? null : parseNumberText(text);
            return number === null
                ? { problem: 'mora biti broj, npr. 12.5' }
                : { text: number };
        }
        case 'boolean':
            return value === true || value === 'true'
                ? { text: 'true' }
                : value === false || value === 'false'
                  ? { text: 'false' }
                  : { problem: 'mora biti true ili false' };
        case 'range': {
            const range = nestedValue(value);
            return isRecord(range) &&
                typeof range.min === 'number' &&
                typeof range.max === 'number'
                ? {
                      text: JSON.stringify({ min: range.min, max: range.max }),
                  }
                : { problem: 'mora biti raspon, npr. {"min": 1, "max": 5}' };
        }
        case 'image': {
            const image = nestedValue(value);
            return isRecord(image) &&
                typeof image.url === 'string' &&
                /^(https?:\/\/|\/[^/])\S*$/u.test(image.url)
                ? { text: JSON.stringify({ url: image.url }) }
                : { problem: 'mora biti slika, npr. {"url": "https://…"}' };
        }
        case 'json': {
            const json = nestedValue(value);
            // A field with described parts holds an object, never a list.
            if (dataType !== 'json') {
                return isRecord(json)
                    ? { text: JSON.stringify(json) }
                    : {
                          problem:
                              'mora biti JSON objekt, npr. {"oznaka": "…"}',
                      };
            }
            return isRecord(json) || Array.isArray(json)
                ? { text: JSON.stringify(json) }
                : { problem: 'mora biti JSON objekt ili popis' };
        }
        default:
            return text === null ? { problem: 'mora biti tekst' } : { text };
    }
}

/** Whether a stored text says the same as a text read from a file. */
export function isSameImportedValue(
    dataType: string,
    storedText: string,
    importedText: string,
) {
    const stored = readImportedValue(dataType, storedText);
    return (
        'text' in stored &&
        (stored.text === importedText ||
            (dataType === 'number' &&
                Number(stored.text) === Number(importedText)))
    );
}
