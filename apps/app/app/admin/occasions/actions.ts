'use server';

import {
    createSurveyDefinition,
    getAdventCalendarTopUsers,
    getSurveyByKey,
    markAdventPhysicalGiftFulfilled,
} from '@gredice/storage';
import {
    advent2026CalendarId,
    advent2026SurveyKey,
} from '@gredice/storage/adventPhysicalGiftSurveyContract';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '../../../lib/auth/auth';
import { KnownPages } from '../../../src/KnownPages';
import { advent2026Survey } from './advent2026Survey';

export async function getAdventTopUsers(year: number) {
    await auth(['admin']);
    return await getAdventCalendarTopUsers(year);
}

export async function markAdvent2026GiftFulfilled(accountId: string) {
    const { userId } = await auth(['admin']);
    if (typeof accountId !== 'string' || !accountId.trim()) {
        throw new Error('Neispravan račun.');
    }

    const fulfilled = await markAdventPhysicalGiftFulfilled(
        accountId,
        advent2026CalendarId,
        userId,
    );
    if (!fulfilled) {
        throw new Error('Račun nema pravo na adventski poklon.');
    }
    revalidatePath(KnownPages.Occasions);
}

export async function prepareAdvent2026GiftSurvey() {
    const { userId } = await auth(['admin']);
    const existing = await getSurveyByKey(advent2026SurveyKey);
    if (existing) {
        redirect(KnownPages.Survey(existing.id));
    }

    let surveyId: string;
    try {
        ({ surveyId } = await createSurveyDefinition({
            ...advent2026Survey,
            createdByUserId: userId,
        }));
    } catch (error) {
        const concurrent = await getSurveyByKey(advent2026SurveyKey);
        if (!concurrent) {
            throw error;
        }
        surveyId = concurrent.id;
    }
    revalidatePath(KnownPages.Surveys);
    redirect(KnownPages.Survey(surveyId));
}
