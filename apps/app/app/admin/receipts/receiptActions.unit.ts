import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

let allowAdmin = true;
let checks = 0;
let status = 'failed';
const refreshed: string[] = [];

mock.module('@gredice/fiscalization/server', {
    exports: {
        diagnoseReceiptCertificate: async () => {
            checks++;
            return { environment: 'educ' };
        },
        fiscalizeReceipt: async (receiptId: number) => ({
            status,
            reason: 'cis_rejected',
            receiptId,
            message: 'Rejected.',
        }),
    },
});
mock.module('@gredice/storage', {
    exports: {
        getReceipt: async () => null,
        softDeleteReceipt: async () => {},
    },
});
mock.module('next/cache', {
    exports: { revalidatePath: (path: string) => refreshed.push(path) },
});
mock.module('next/navigation', { exports: { redirect: () => {} } });
mock.module('../../../lib/auth/auth.ts', {
    exports: {
        auth: async (roles: string[]) => {
            assert.deepEqual(roles, ['admin']);
            if (!allowAdmin) throw new Error('Forbidden');
        },
    },
});

const { fiscalizeReceiptAction } = await import('./[receiptId]/actions.ts');

test('a receipt that is not fiscalized says so, and its page is refreshed', async () => {
    assert.deepEqual(await fiscalizeReceiptAction(5), {
        success: false,
        message: 'Račun nije fiskaliziran. Razlog piše pod „CIS poruka”.',
    });
    status = 'confirmed';
    assert.deepEqual(await fiscalizeReceiptAction(5), { success: true });
    assert.deepEqual(refreshed, ['/admin/receipts/5', '/admin/receipts/5']);
});

test('only an admin can run the receipt certificate check', async () => {
    const { checkCertificateAction } = await import(
        './checkCertificateAction.ts'
    );
    allowAdmin = false;
    await assert.rejects(checkCertificateAction(), /Forbidden/);
    assert.equal(checks, 0);
    allowAdmin = true;
    assert.deepEqual(await checkCertificateAction(), { environment: 'educ' });
    assert.equal(checks, 1);
});
