import type { SelectAttributeDefinition } from '@gredice/storage';
import { normalizeSunflowerPackageAttributeValue } from '../../../../src/entities/sunflowerPackageAdmin';
import type { EntityImportResult } from './entityImportResult';
import { isSameImportedValue, readImportedValue } from './entityImportValue';

type ImportDefinition = Pick<
    SelectAttributeDefinition,
    | 'category'
    | 'dataType'
    | 'entityTypeName'
    | 'id'
    | 'label'
    | 'multiple'
    | 'name'
    | 'required'
>;

export type EntityImportField<Definition> = {
    /** As written in the file. */
    name: string;
    definition: Definition;
    /** Everything the field should hold; none empties it. */
    values: string[];
    /** What the record does not have yet, `null` when it gets emptied. */
    newValues: (string | null)[];
};

function path({ category, name }: ImportDefinition) {
    return `${category}.${name}`;
}

function isEmpty(value: unknown) {
    return value === null || value === '';
}

/**
 * The texts to store for one field of the file. A value the record already has
 * keeps its stored text, so that only real differences count as a change.
 */
function readImportedField(
    definition: ImportDefinition,
    value: unknown,
    storedTexts: string[],
): { values: string[] } | { problem: string } {
    let items: unknown[] = [];
    if (definition.multiple && Array.isArray(value)) {
        items = value.filter((item) => !isEmpty(item));
    } else if (!isEmpty(value)) {
        if (definition.multiple) {
            return { problem: 'mora biti popis, npr. ["a", "b"]' };
        }
        items = [value];
    }

    const values: string[] = [];
    for (const item of items) {
        const read = readImportedValue(definition.dataType, item);
        if ('problem' in read) {
            return read;
        }
        const text =
            normalizeSunflowerPackageAttributeValue(definition, read.text) ??
            read.text;
        const sameText = storedTexts.find((storedText) =>
            isSameImportedValue(definition.dataType, storedText, text),
        );
        values.push(sameText ?? text);
    }
    if (
        definition.dataType.startsWith('ref:') &&
        new Set(values).size < values.length
    ) {
        return { problem: 'isti zapis je naveden više puta' };
    }

    return { values };
}

/**
 * Compares a file of `{ fieldName: value }` with a record and says what to
 * save, without saving anything. Unknown fields are skipped. A list given for
 * a field that allows several values replaces the ones it has.
 */
export function planEntityImport<Definition extends ImportDefinition>(
    data: object,
    definitions: Definition[],
    attributes: { attributeDefinitionId: number; value: string | null }[],
) {
    const fields: EntityImportField<Definition>[] = [];
    const problems: EntityImportResult['problems'] = [];
    const skipped: string[] = [];

    for (const [name, value] of Object.entries(data)) {
        const matches = definitions.filter(
            (definition) =>
                definition.name === name || path(definition) === name,
        );
        const [definition] = matches;
        if (!definition) {
            skipped.push(name);
            continue;
        }
        if (matches.length > 1) {
            const message = `postoji u više kategorija, navedi ga kao ${matches.map(path).join(' ili ')}`;
            problems.push({ name, message });
            continue;
        }
        if (fields.some((field) => field.definition.id === definition.id)) {
            problems.push({ name, message: 'polje je navedeno više puta' });
            continue;
        }

        const storedTexts = attributes.flatMap((attribute) =>
            attribute.attributeDefinitionId === definition.id && attribute.value
                ? [attribute.value]
                : [],
        );
        const field = readImportedField(definition, value, storedTexts);
        if ('problem' in field) {
            problems.push({ name, message: field.problem });
            continue;
        }
        const isEmptied = field.values.length === 0 && storedTexts.length > 0;
        fields.push({
            name,
            definition,
            values: field.values,
            newValues: isEmptied
                ? [null]
                : field.values.filter((text) => !storedTexts.includes(text)),
        });
    }

    return { fields, problems, skipped };
}
