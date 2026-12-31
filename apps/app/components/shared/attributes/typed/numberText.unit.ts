import assert from 'node:assert/strict';
import test from 'node:test';
import { parseNumberText, stepNumberText } from './numberText';

function steps(start: string, direction: 1 | -1, count: number) {
    const values = [start];
    for (let index = 0; index < count; index += 1) {
        values.push(stepNumberText(values[index] ?? '', direction));
    }
    return values;
}

test('plus and minus move the last decimal the number is written with', () => {
    assert.deepEqual(steps('1.1', 1, 2), ['1.1', '1.2', '1.3']);
    assert.deepEqual(steps('0.9', 1, 2), ['0.9', '1.0', '1.1']);
    assert.deepEqual(steps('10', 1, 1), ['10', '11']);
    assert.deepEqual(steps('1.01', 1, 1), ['1.01', '1.02']);
    assert.deepEqual(steps('1.10', -1, 1), ['1.10', '1.09']);
});

test('stepping goes through zero into negative numbers and back', () => {
    assert.deepEqual(steps('0.1', -1, 2), ['0.1', '0.0', '-0.1']);
    assert.deepEqual(steps('-0.2', 1, 3), ['-0.2', '-0.1', '0.0', '0.1']);
    assert.deepEqual(steps('-9', -1, 1), ['-9', '-10']);
});

test('a thousand steps never leave a rounding error', () => {
    let up = '0.00';
    for (let index = 1; index <= 1000; index += 1) {
        up = stepNumberText(up, 1);
        assert.equal(up, (index / 100).toFixed(2));
    }
    let down = up;
    for (let index = 999; index >= 0; index -= 1) {
        down = stepNumberText(down, -1);
        assert.equal(down, (index / 100).toFixed(2));
    }
});

test('long decimals and large whole numbers keep their digits', () => {
    assert.equal(stepNumberText('45.8150108', 1), '45.8150109');
    assert.equal(stepNumberText('0.000000001', 1), '0.000000002');
    assert.equal(stepNumberText('1234567890123456', 1), '1234567890123457');
});

test('a value the old buttons saved with a rounding error is stepped as meant', () => {
    assert.equal(stepNumberText('1.2000000000000002', 1), '1.3');
    assert.equal(stepNumberText('0.7999999999999999', -1), '0.7');
    assert.equal(stepNumberText('-0.30000000000000004', 1), '-0.2');
});

test('a decimal comma is stored as a point', () => {
    assert.equal(parseNumberText('1,5'), '1.5');
    assert.equal(parseNumberText('-0,25'), '-0.25');
    assert.equal(parseNumberText(' 12 '), '12');
    assert.equal(parseNumberText('1.50'), '1.50');
    assert.equal(parseNumberText('45.8150108'), '45.8150108');
});

test('text that is not one plain number is refused', () => {
    for (const text of [
        '',
        ' ',
        'abc',
        '12 kg',
        '1.234,5',
        '1,2,3',
        '10-15',
        '1e3',
        'NaN',
        'null',
        '--1',
        '1.',
        ',5',
    ]) {
        assert.equal(parseNumberText(text), null, `"${text}"`);
    }
});
