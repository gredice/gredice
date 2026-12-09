import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    type BlockFaceCoverage,
    blockBoundaryFace,
    indexBlockFaces,
    isBlockFaceHidden,
    type Triangle3,
} from './blockFaceCoverage';

function boundary(triangle: Triangle3) {
    const face = blockBoundaryFace(triangle);
    assert.ok(face);
    return face;
}

test('projection preserves axis ties, winding, signed zero, and bins', () => {
    const forward = boundary([
        [-0, 0, -0],
        [1, -1, 0],
        [1, 0, -1],
    ]);
    const reversed = boundary([
        [-0, 0, -0],
        [1, 0, -1],
        [1, -1, 0],
    ]);
    assert.deepEqual(forward, {
        axis: 0,
        plane: '0:-1000000:-1000000:0',
        positive: true,
        polygon: [
            [0, -0],
            [-1, 0],
            [0, -1],
        ],
        bins: ['-1:-1', '-1:0', '0:-1', '0:0'],
    });
    assert.deepEqual(reversed, {
        ...forward,
        positive: false,
        polygon: [
            [-1, 0],
            [0, -1],
            [0, -0],
        ],
    });
    assert.deepEqual(
        boundary([
            [-0.5, 0, -0.5],
            [-0.5, 0, 0.5],
            [0.5, 0, -0.5],
        ]).bins,
        ['0:0'],
    );
    assert.equal(
        blockBoundaryFace([
            [0, 0, 0],
            [0, 1, 0],
            [0, 2, 0],
        ]),
        undefined,
    );
    assert.equal(
        blockBoundaryFace([
            [0, 0, 0],
            [0, 1, 0],
            [0, 0, Infinity],
        ]),
        undefined,
    );
});

test('single-bin faces share cached hits and misses per immutable snapshot', () => {
    class CountedCoverage extends Map<
        string,
        NonNullable<ReturnType<BlockFaceCoverage['get']>>
    > {
        reads = 0;
        override get(key: string) {
            this.reads++;
            return super.get(key);
        }
    }

    const triangle: Triangle3 = [
        [-0.5, 0, -0.5],
        [-0.5, 0, 0.5],
        [0.5, 0, -0.5],
    ];
    const flipped = boundary([triangle[0], triangle[2], triangle[1]]);
    const first = boundary(triangle);
    const second = boundary(triangle);
    const noCoverage = new CountedCoverage();
    const noBlockers = [noCoverage];
    assert.equal(isBlockFaceHidden(first, noBlockers), false);
    assert.equal(isBlockFaceHidden(second, noBlockers), false);
    assert.equal(noCoverage.reads, 1);

    const coverage = new CountedCoverage(indexBlockFaces([flipped]));
    const blockers = [noCoverage, coverage];
    assert.equal(isBlockFaceHidden(first, blockers), true);
    assert.equal(isBlockFaceHidden(second, blockers), true);
    assert.equal(coverage.reads, 1);
    assert.equal(isBlockFaceHidden(first, noBlockers), false);
    assert.equal(noCoverage.reads, 2);
});

test('a multi-bin surface needs all covering blockers and restores on removal', () => {
    const subject = boundary([
        [0, 0, 0],
        [0, 0, 2],
        [2, 0, 0],
    ]);
    assert.ok(subject.bins.length > 1);
    const left = indexBlockFaces([
        boundary([
            [0, 0, 0],
            [1, 0, 1],
            [0, 0, 2],
        ]),
    ]);
    const right = indexBlockFaces([
        boundary([
            [0, 0, 0],
            [2, 0, 0],
            [1, 0, 1],
        ]),
    ]);
    assert.equal(isBlockFaceHidden(subject, [left]), false);
    assert.equal(isBlockFaceHidden(subject, [right]), false);
    assert.equal(isBlockFaceHidden(subject, [left, right]), true);
    assert.equal(isBlockFaceHidden(subject, [right, left]), true);
    assert.equal(isBlockFaceHidden(subject, [right]), false);
});
