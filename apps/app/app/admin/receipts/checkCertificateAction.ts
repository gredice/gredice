'use server';

import { diagnoseReceiptCertificate } from '@gredice/fiscalization/server';
import { auth } from '../../../lib/auth/auth';

export async function checkCertificateAction() {
    await auth(['admin']);
    return diagnoseReceiptCertificate();
}
