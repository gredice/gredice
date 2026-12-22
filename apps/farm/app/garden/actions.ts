'use server';

import { saveFarmLayout } from '@gredice/storage';
import type { FarmLayout } from '@gredice/storage/farmLayout';
import { revalidatePath } from 'next/cache';
import { auth } from '../../lib/auth/auth';

export async function saveLayout(farmId: number, layout: FarmLayout) {
    const { userId } = await auth(['farmer', 'admin']);
    const result = await saveFarmLayout(userId, farmId, layout);
    if (result === 'saved') revalidatePath('/garden');
    return result;
}
