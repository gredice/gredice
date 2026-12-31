import type { updateGardenVisibilityAction as updateVisibility } from '../app/admin/gardens/[gardenId]/actions';
import { nextSignal } from './nextSignal';

export const updateGardenVisibilityAction: typeof updateVisibility = async (
    change,
) => {
    const response = await fetch('/garden-visibility-test-action', {
        method: 'POST',
        body: JSON.stringify(change),
    });
    if (response.status === 401) {
        throw nextSignal('NEXT_HTTP_ERROR_FALLBACK;401');
    }
    return response.json();
};
