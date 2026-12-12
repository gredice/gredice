'use server';

import { createPayoutRequest } from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { auth } from '../../lib/auth/auth';

export async function requestPayoutAction(
    farmId: number,
    amount: number,
    currency: string,
    note?: string,
) {
    const { userId } = await auth(['farmer', 'admin']);
    if (note !== undefined && (typeof note !== 'string' || note.length > 500)) {
        throw new Error('Napomena nije valjana.');
    }
    const request = await createPayoutRequest(
        userId,
        farmId,
        amount,
        currency,
        note?.trim() || undefined,
    );
    revalidatePath('/payouts');
    return request.id;
}
