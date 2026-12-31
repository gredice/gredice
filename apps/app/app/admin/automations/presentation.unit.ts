import assert from 'node:assert/strict';
import test from 'node:test';
import {
    automationConfigFieldDescription,
    automationModuleKeys,
} from './presentation.ts';

test('the help of „Ciljani status” says when notSprouted refunds the customer', () => {
    const field = {
        key: 'targetStatus',
        label: 'Target status',
        type: 'string',
    } as const;

    assert.equal(
        automationConfigFieldDescription(
            {
                key: automationModuleKeys.actionUpdateRaisedBedFieldPlantAttributes,
                kind: 'action',
                title: 'Update plant',
                description: '',
                category: '',
                configFields: [field],
                dryRunSupported: true,
                mutatesData: true,
                retryable: false,
            },
            field,
        ),
        'Status notSprouted šalje kupcu obavijest. Ako je od sijanja prošlo najmanje 15 dana i biljka nikad nije proklijala, jednom po sadnji vraća kupcu plaćeni iznos i farmeru oduzima 50 % cijene sijanja.',
    );
});
