import { auth } from './auth';

/**
 * What to tell somebody without an admin session, or `null` when an admin is
 * signed in. `auth` alone refuses with another page, and that page
 * replaces the form with everything typed in it.
 */
export async function adminRefusal() {
    try {
        await auth(['admin']);
        return null;
    } catch (error) {
        // This is how Next marks `forbidden()` and `unauthorized()`.
        if (
            error instanceof Error &&
            'digest' in error &&
            typeof error.digest === 'string' &&
            error.digest.startsWith('NEXT_HTTP_ERROR_FALLBACK;')
        ) {
            return 'Nisi prijavljen kao admin. Prijavi se u drugoj kartici i pokušaj ponovno.';
        }
        throw error;
    }
}
