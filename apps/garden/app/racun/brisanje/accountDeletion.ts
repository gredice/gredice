import { clientPublic } from '@gredice/client';

export type DeletionState =
    | { step: 'checking' | 'missing' | 'invalid' | 'failed' | 'uncertain' }
    | { step: 'blocked' | 'changed'; message: string }
    | {
          step: 'ready' | 'deleting';
          accountLabel: string;
          gardenNames: string[];
          gardenVersion: string;
          hasOtherAccounts: boolean;
      }
    | { step: 'deleted'; deletedUser: boolean };

// A token can come from an older email's query string or a new one's fragment.
// Keep it out of history and query caches. Never choose between ambiguous links.
export function consumeDeletionLink() {
    const url = new URL(window.location.href);
    const tokens = [
        ...url.searchParams.getAll('token'),
        ...new URLSearchParams(url.hash.slice(1)).getAll('token'),
    ];
    if (tokens.length === 0) return undefined;
    window.history.replaceState(null, '', url.pathname);
    return tokens.length === 1 ? tokens[0].trim() : '';
}

function blocked({
    code,
    error,
}: {
    code: string;
    error: string;
}): DeletionState {
    return {
        step: code === 'changed' ? 'changed' : 'blocked',
        message:
            ['shared', 'review', 'unavailable', 'changed'].includes(code) &&
            typeof error === 'string' &&
            error.trim()
                ? error
                : 'Za pomoć pri brisanju računa javi se podršci.',
    };
}

function privateRequest(timeout: number) {
    const init: RequestInit = {
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(timeout),
    };
    return { init };
}

export async function previewDeletion(token: string): Promise<DeletionState> {
    try {
        const response = await clientPublic().api.accounts[
            'delete-preview'
        ].$post({ json: { token } }, privateRequest(30_000));
        if (response.status === 400) return { step: 'invalid' };
        if (response.status === 409) return blocked(await response.json());
        if (response.status === 200) {
            const {
                accountLabel,
                gardenNames,
                gardenVersion,
                hasOtherAccounts,
            } = await response.json();
            if (
                typeof accountLabel === 'string' &&
                accountLabel.trim() &&
                typeof gardenVersion === 'string' &&
                typeof hasOtherAccounts === 'boolean' &&
                Array.isArray(gardenNames) &&
                gardenNames.every((name) => typeof name === 'string')
            ) {
                return {
                    step: 'ready',
                    accountLabel,
                    gardenNames,
                    gardenVersion,
                    hasOtherAccounts,
                };
            }
        }
    } catch {
        // The confirmation control stays hidden until the server verifies scope.
    }
    return { step: 'failed' };
}

export async function confirmDeletion(
    token: string,
    hasOtherAccounts: boolean,
    gardenVersion: string,
): Promise<DeletionState> {
    try {
        const response = await clientPublic().api.accounts.$delete(
            { json: { token, hasOtherAccounts, gardenVersion } },
            privateRequest(60_000),
        );
        if (response.status === 400) return { step: 'invalid' };
        if (response.status === 409) return blocked(await response.json());
        if (response.status === 200) {
            const { success, deletedUser } = await response.json();
            if (success === true && typeof deletedUser === 'boolean') {
                return { step: 'deleted', deletedUser };
            }
        }
    } catch {
        // A lost response can follow a committed deletion. Never auto-retry it.
    }
    return { step: 'uncertain' };
}
