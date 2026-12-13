'use server';
import {
    changeKnowledgePersonalView,
    KnowledgeError,
    type PersonalViewChange,
    type PersonalViewLocation,
} from '@gredice/storage';
import { refresh } from 'next/cache';
import { knowledgeActor, knowledgePreferenceScope } from './data';

export async function changePersonalView(
    scope: string,
    location: PersonalViewLocation,
    change: PersonalViewChange,
) {
    const actor = await knowledgeActor();
    try {
        // A tab opened before an account switch must never write the old
        // user's settings into the new account.
        if (
            scope !== knowledgePreferenceScope(actor.userId, location.sectionId)
        )
            throw new KnowledgeError(
                'Korisnik je promijenjen. Osvježite stranicu.',
            );
        const views = await changeKnowledgePersonalView(
            actor,
            location,
            change,
        );
        refresh();
        return { ok: true as const, item: views };
    } catch (error) {
        return {
            ok: false as const,
            error:
                error instanceof KnowledgeError
                    ? error.message
                    : 'Promjena osobnog prikaza nije spremljena. Pokušajte ponovno.',
        };
    }
}
