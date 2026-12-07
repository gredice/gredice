import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    findSlugPath,
    findSlugPathToCandidate,
    type SlugPathCell,
} from './slugPathfinding';

function cell(x: number, z: number, moisture = 0.8): SlugPathCell {
    return { id: `${x}:${z}`, moisture, x, y: 0, z };
}

describe('slug pathfinding', () => {
    it('stays entirely within eligible habitat', () => {
        const habitat = [
            cell(0, 0),
            cell(0, 1),
            cell(0, 2),
            cell(1, 2),
            cell(2, 2),
        ];
        const path = findSlugPath({
            habitat,
            start: cell(0, 0),
            target: cell(2, 2),
        });

        assert.equal(path.status, 'path');
        assert.deepEqual(
            path.points.map(({ x, z }) => [x, z]),
            [
                [0, 0],
                [0, 1],
                [0, 2],
                [1, 2],
                [2, 2],
            ],
        );
    });

    it('does not cut diagonally across missing or invalid cells', () => {
        const path = findSlugPath({
            habitat: [cell(0, 0), cell(1, 1)],
            start: cell(0, 0),
            target: cell(1, 1),
        });

        assert.equal(path.status, 'unreachable');
        assert.deepEqual(path.points, []);
    });

    it('rejects targets outside the eligible habitat set', () => {
        const path = findSlugPath({
            habitat: [cell(0, 0), cell(0, 1)],
            start: cell(0, 0),
            target: cell(1, 0),
        });

        assert.equal(path.status, 'unreachable');
    });

    it('distinguishes exhausting the visit budget from an empty frontier', () => {
        const corridor = Array.from({ length: 256 }, (_, x) => cell(x, 0));
        const start = cell(0, 0);
        const far = cell(256, 0);
        const isolated = cell(500, 0);
        const exhausted = findSlugPath({
            habitat: [...corridor, far],
            start,
            target: far,
        });
        assert.equal(exhausted.status, 'budget-exhausted');
        assert.equal(exhausted.visitedCellCount, 256);
        assert.equal(
            findSlugPath({
                habitat: [...corridor, isolated],
                start,
                target: isolated,
            }).status,
            'unreachable',
        );

        const near = cell(255, 0);
        const picked = findSlugPathToCandidate({
            candidates: [far, near],
            habitat: [...corridor, far],
            start,
        });
        assert.equal(picked?.path.status, 'path');
        assert.equal(picked?.target.id, near.id);
    });
});
