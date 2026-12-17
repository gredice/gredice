import 'server-only';
import { revalidatePath } from 'next/cache';
import { KnownPages } from '../../src/KnownPages';

export function revalidateSocialPublishing() {
    revalidatePath(KnownPages.SocialPublishing);
    revalidatePath(KnownPages.SocialPlanner);
}
