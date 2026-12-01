import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    raisedBedFieldGrowthLabel,
    raisedBedFieldGrowthProgress,
} from './raisedBedFieldGrowth';

describe('raised bed field growth', () => {
    it('weighs each stage by its share of the lifecycle', () => {
        assert.equal(
            raisedBedFieldGrowthProgress([
                { percentage: 20, value: 100 },
                { percentage: 60, value: 50 },
                { percentage: 20, value: 0 },
            ]),
            50,
        );
    });

    it('is full once every stage is done', () => {
        assert.equal(
            raisedBedFieldGrowthProgress([
                { percentage: 30, value: 100 },
                { percentage: 70, value: 100 },
            ]),
            100,
        );
    });

    it('normalises shares that do not add up to 100', () => {
        assert.equal(
            raisedBedFieldGrowthProgress([
                { percentage: 10, value: 100 },
                { percentage: 30, value: 0 },
            ]),
            25,
        );
    });

    it('clamps stage values and ignores stages without a share', () => {
        assert.equal(
            raisedBedFieldGrowthProgress([
                { percentage: 50, value: 140 },
                { percentage: 50, value: -20 },
                { percentage: 0, value: 100 },
            ]),
            50,
        );
    });

    it('is empty without any stage to measure', () => {
        assert.equal(raisedBedFieldGrowthProgress([]), 0);
        assert.equal(
            raisedBedFieldGrowthProgress([
                { percentage: 0, value: 80 },
                { percentage: Number.NaN, value: 80 },
            ]),
            0,
        );
    });

    it('labels the bar with the rounded percentage', () => {
        assert.equal(raisedBedFieldGrowthLabel(64.6), 'Napredak rasta 65 %');
        assert.equal(raisedBedFieldGrowthLabel(130), 'Napredak rasta 100 %');
    });
});
