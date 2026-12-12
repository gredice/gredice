import { expect, test } from '@playwright/test';
import {
    buildGreenhouseTransplantingOperationLabel,
    getScheduleOperationCrop,
} from './scheduleOperationPresentation';

const parsley = {
    id: 213,
    information: {
        name: 'Peršin lisnati',
        plant: { id: 148, attributes: { seedingDistance: 15 } },
    },
};

test('shows how many greenhouse seedlings to transplant into the field', () => {
    expect(
        buildGreenhouseTransplantingOperationLabel({
            operationEntityId: 593,
            operationLabel: 'Presađivanje presadnica',
            plantSort: parsley,
            sowingLocation: 'greenhouse',
        }),
    ).toBe(
        'Presađivanje presadnica: Peršin lisnati · presaditi 4 biljke u polje',
    );
});

test('does not change another operation or a direct-sown plant', () => {
    expect(
        buildGreenhouseTransplantingOperationLabel({
            operationEntityId: 594,
            operationLabel: 'Okopavanje',
            plantSort: parsley,
            sowingLocation: 'greenhouse',
        }),
    ).toBeNull();
    expect(
        buildGreenhouseTransplantingOperationLabel({
            operationEntityId: 593,
            operationLabel: 'Presađivanje presadnica',
            plantSort: parsley,
            sowingLocation: 'direct',
        }),
    ).toBeNull();
});

test('makes a missing transplant count explicit', () => {
    expect(
        buildGreenhouseTransplantingOperationLabel({
            operationEntityId: 593,
            operationLabel: 'Presađivanje presadnica',
            plantSort: {
                id: 214,
                information: { name: 'Salata', plant: { id: 156 } },
            },
            sowingLocation: 'greenhouse',
        }),
    ).toBe(
        'Presađivanje presadnica: Salata · broj biljaka za presađivanje nije zabilježen',
    );
});

test('uses only the selected planting for a shared anchor and no crop for whole-bed work', () => {
    const field = { plantSortId: 1, sowingLocation: 'greenhouse' };
    const planting = {
        plantSortId: 2,
        plantCount: 6,
        selectedTask: { sowingLocation: 'direct' as const },
    };
    expect(
        getScheduleOperationCrop({
            wholeBed: false,
            plantingId: 15,
            planting,
            field,
        }),
    ).toEqual({
        plantSortId: 2,
        plantCount: 6,
        sowingLocation: 'direct',
    });
    expect(
        getScheduleOperationCrop({ wholeBed: false, plantingId: 15, field }),
    ).toEqual({
        plantSortId: undefined,
        plantCount: null,
        sowingLocation: undefined,
    });
    expect(
        getScheduleOperationCrop({
            wholeBed: true,
            plantingId: 15,
            planting,
            field,
        }),
    ).toEqual({
        plantSortId: undefined,
        plantCount: undefined,
        sowingLocation: undefined,
    });
    expect(getScheduleOperationCrop({ wholeBed: false, field })).toMatchObject(
        field,
    );
});

test('uses a selected greenhouse planting count instead of the default catalogue density', () => {
    const input = {
        operationEntityId: 593,
        operationLabel: 'Presađivanje presadnica',
        plantSort: parsley,
        sowingLocation: 'greenhouse',
    };
    expect(
        buildGreenhouseTransplantingOperationLabel({ ...input, plantCount: 6 }),
    ).toContain('presaditi 6 biljaka ukupno');
    expect(
        buildGreenhouseTransplantingOperationLabel({
            ...input,
            plantCount: null,
        }),
    ).toContain('nije zabilježen');
});
