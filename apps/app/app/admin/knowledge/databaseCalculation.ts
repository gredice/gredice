import type {
    KnowledgeColumn,
    KnowledgeItem,
    KnowledgeRelation,
} from '@gredice/storage/knowledge';
import { computed, normalizedDate, numeric } from './databaseModel';

export function aggregate(
    numbers: number[],
    kind: KnowledgeColumn['aggregate'] = 'sum',
) {
    if (kind === 'count') return String(numbers.length);
    if (!numbers.length) return '';
    if (kind === 'first') return numberLabel(numbers[0]);
    const sum = numbers.reduce((prev, value) => prev + value, 0);
    const result =
        kind === 'average'
            ? sum / numbers.length
            : kind === 'min'
              ? Math.min(...numbers)
              : kind === 'max'
                ? Math.max(...numbers)
                : sum;
    return numberLabel(result);
}

function numberLabel(n: number) {
    return Number.isFinite(n) ? String(Number(n.toPrecision(12))) : '#GREŠKA';
}

// A bounded expression grammar with numeric results only. The optional
// semicolon argument separator leaves decimal commas unambiguous in calls.
export function formula(
    expression: string,
    lookup: (name: string) => number | undefined,
) {
    if (expression.length > 1024) return '#GREŠKA';
    const decimalCommas =
        expression.includes(';') || !/[A-Za-z]+\s*\(/.test(expression);
    const tokens =
        expression.match(
            decimalCommas
                ? /\[[^\]\n]+\]|\d+(?:[.,]\d+)?|[a-z]+|<=|>=|!=|==|\S/gi
                : /\[[^\]\n]+\]|\d+(?:\.\d+)?|[a-z]+|<=|>=|!=|==|\S/gi,
        ) ?? [];
    if (tokens.length > 150 || !tokens.length) return '#GREŠKA';
    let index = 0;
    let malformed = false;
    function fail() {
        malformed = true;
        return NaN;
    }
    function call(name: string, args: number[]) {
        const [n, places = 0, otherwise] = args;
        if (name === 'IF')
            return args.length === 3 && Number.isFinite(n)
                ? n
                    ? places
                    : otherwise
                : fail();
        if (!args.length || !args.every(Number.isFinite)) return NaN;
        switch (name) {
            case 'SUM':
                return args.reduce((a, b) => a + b, 0);
            case 'AVG':
                return args.reduce((a, b) => a + b, 0) / args.length;
            case 'MIN':
                return Math.min(...args);
            case 'MAX':
                return Math.max(...args);
            case 'ABS':
                return args.length === 1 ? Math.abs(n) : fail();
            case 'CEIL':
                return args.length === 1 ? Math.ceil(n) : fail();
            case 'FLOOR':
                return args.length === 1 ? Math.floor(n) : fail();
            case 'ROUND': {
                if (
                    args.length > 2 ||
                    !Number.isInteger(places) ||
                    Math.abs(places) > 12
                )
                    return fail();
                const scale = 10 ** places;
                return (
                    (Math.sign(n) *
                        Math.round((Math.abs(n) + Number.EPSILON) * scale)) /
                    scale
                );
            }
            default:
                return fail();
        }
    }
    function atom(): number {
        const token = tokens[index++];
        if (!token) return fail();
        if (token === '(') {
            const result = comparison();
            return tokens[index++] === ')' ? result : fail();
        }
        if (token === '-') return -atom();
        if (token === '+') return atom();
        if (token.startsWith('[') && token.endsWith(']'))
            return lookup(token.slice(1, -1)) ?? NaN;
        if (/^[a-z]+$/i.test(token) && tokens[index++] === '(') {
            const args = [comparison()];
            while (tokens[index] === ',' || tokens[index] === ';') {
                index++;
                args.push(comparison());
            }
            if (tokens[index++] !== ')') return fail();
            return call(token.toUpperCase(), args);
        }
        return numeric(token) ?? fail();
    }
    function product() {
        let n = atom();
        while (tokens[index] === '*' || tokens[index] === '/') {
            const op = tokens[index++];
            const rhs = atom();
            n = op === '*' ? n * rhs : rhs === 0 ? NaN : n / rhs;
        }
        return n;
    }
    function sum() {
        let n = product();
        while (tokens[index] === '+' || tokens[index] === '-') {
            const op = tokens[index++];
            const rhs = product();
            n = op === '+' ? n + rhs : n - rhs;
        }
        return n;
    }
    function comparison(): number {
        const left = sum();
        const op = tokens[index];
        if (!['=', '==', '!=', '<', '>', '<=', '>='].includes(op)) return left;
        index++;
        const right = sum();
        if (!Number.isFinite(left) || !Number.isFinite(right)) return NaN;
        switch (op) {
            case '!=':
                return Number(left !== right);
            case '<':
                return Number(left < right);
            case '>':
                return Number(left > right);
            case '>=':
                return Number(left >= right);
            case '<=':
                return Number(left <= right);
            default:
                return Number(left === right);
        }
    }
    const result = comparison();
    return !malformed && index === tokens.length
        ? numberLabel(result)
        : '#GREŠKA';
}

type Source = Pick<KnowledgeItem, 'title' | 'fields'> & {
    id?: string;
    parentId?: string | null;
};
type CalculationRow = {
    parentId?: string | null;
    values: Record<string, string>;
    columns: KnowledgeColumn[];
    evaluated: Map<string, string>;
};

export function projectRows<T extends Source>(
    rows: T[],
    columns: KnowledgeColumn[],
    relations: KnowledgeRelation[] = [],
) {
    const cells = columns.filter((c) => computed(c) || c.type === 'date');
    if (!cells.length) return rows;
    const schemas = new Map(relations.map((r) => [r.id, r.columns]));
    const byId = new Map<string, CalculationRow>();
    for (const related of relations) {
        const schema = related.parentId && schemas.get(related.parentId);
        if (schema && related.properties)
            byId.set(related.id, {
                parentId: related.parentId,
                values: related.properties,
                columns: schema,
                evaluated: new Map(),
            });
    }
    const local = rows.map((row) => {
        const current: CalculationRow = {
            parentId: row.parentId,
            values: row.fields.properties ?? {},
            columns,
            evaluated: new Map(),
        };
        if (row.id) byId.set(row.id, current);
        return current;
    });
    function evaluate(
        row: CalculationRow,
        column: KnowledgeColumn,
        depth = 0,
    ): string {
        const raw = row.values[column.key] ?? '';
        if (!computed(column))
            return column.type === 'date' && raw ? normalizedDate(raw) : raw;
        const cached = row.evaluated.get(column.key);
        if (cached !== undefined) return cached;
        if (depth > 64) return '#GREŠKA';
        // Mark before recursing so cycles through other databases also stop.
        row.evaluated.set(column.key, '#GREŠKA');
        const result =
            column.type === 'formula'
                ? formula(column.expression ?? '', (name) => {
                      const input = row.columns.find((c) => c.name === name);
                      if (!input) return;
                      const value = evaluate(row, input, depth + 1);
                      if (input.type === 'checkbox')
                          return value === 'true' ? 1 : 0;
                      return value ? numeric(value) : 0;
                  })
                : rollup(row, column, depth);
        row.evaluated.set(column.key, result);
        return result;
    }
    function rollup(
        row: CalculationRow,
        column: KnowledgeColumn,
        depth: number,
    ) {
        const link = row.columns.find(
            (c) => c.key === column.relation && c.type === 'relation',
        );
        if (!link) return '';
        const ids = new Set(
            (row.values[link.key] ?? '')
                .split(',')
                .map((id) => id.trim())
                .filter(Boolean),
        );
        if (column.aggregate === 'count') return String(ids.size);
        const numbers: number[] = [];
        for (const id of ids) {
            const target = byId.get(id);
            if (
                !target ||
                target.parentId !== (link.targetDatabaseId ?? row.parentId)
            )
                continue;
            const source = target.columns.find(
                (c) => c.key === column.expression,
            );
            if (!source || (source.type !== 'number' && !computed(source)))
                continue;
            const value = evaluate(target, source, depth + 1);
            if (value === '#GREŠKA') return value;
            const number = numeric(value);
            if (number !== undefined) numbers.push(number);
            if (column.aggregate === 'first') break;
        }
        return aggregate(numbers, column.aggregate);
    }
    return rows.map((row, index) => {
        const current = local[index];
        const values = { ...current.values };
        for (const c of cells) {
            if (c.type === 'date' && !values[c.key]) continue;
            values[c.key] = evaluate(current, c);
        }
        // Keep stored input and exported snapshots out of the projected edit path.
        return { ...row, fields: { ...row.fields, properties: values } };
    });
}
