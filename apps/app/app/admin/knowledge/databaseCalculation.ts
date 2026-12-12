import type {
    KnowledgeColumn,
    KnowledgeItem,
} from '@gredice/storage/knowledge';
import { computed, normalizedDate, numeric, property } from './databaseModel';

export function aggregate(
    numbers: number[],
    kind: KnowledgeColumn['aggregate'] = 'sum',
) {
    if (kind === 'count') return String(numbers.length);
    if (!numbers.length) return '';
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

export function projectRows<
    T extends Pick<KnowledgeItem, 'title' | 'fields'> & { id?: string },
>(rows: T[], columns: KnowledgeColumn[]) {
    const byId = new Map(rows.map((row) => [row.id, row]));
    const cells = columns.filter((c) => computed(c) || c.type === 'date');
    if (!cells.length) return rows;
    const names = new Map(columns.map((c) => [c.name, c]));
    const formulas = cells.filter((c) => c.type === 'formula');
    return rows.map((row) => {
        const values = { ...row.fields.properties };
        for (const c of cells) {
            const raw = property(row, c.key);
            if (c.type === 'date') {
                if (raw) values[c.key] = normalizedDate(raw);
            } else if (c.relation) {
                const ids = new Set(
                    property(row, c.relation)
                        .split(',')
                        .map((id) => id.trim())
                        .filter(Boolean),
                );
                const numbers = Array.from(ids).flatMap((id) => {
                    const target = byId.get(id);
                    if (!target || !c.expression) return [];
                    const n = numeric(property(target, c.expression));
                    return n === undefined ? [] : [n];
                });
                values[c.key] =
                    c.aggregate === 'count'
                        ? String(ids.size)
                        : aggregate(numbers, c.aggregate);
            }
        }
        const evaluated = new Map<string, string>();
        function evaluate(c: KnowledgeColumn): string {
            const cached = evaluated.get(c.key);
            if (cached !== undefined) return cached;
            // A circular dependency sees the error sentinel. Each formula is
            // evaluated at most once per row even for diamond-shaped graphs.
            evaluated.set(c.key, '#GREŠKA');
            const result = formula(c.expression ?? '', (name) => {
                const field = names.get(name);
                if (!field) return;
                const raw =
                    field.type === 'formula'
                        ? evaluate(field)
                        : values[field.key];
                if (field.type === 'checkbox') return raw === 'true' ? 1 : 0;
                return raw ? numeric(raw) : 0;
            });
            evaluated.set(c.key, result);
            return result;
        }
        for (const c of formulas) values[c.key] = evaluate(c);
        // Never send projected values through the save action.
        return { ...row, fields: { ...row.fields, properties: values } };
    });
}
