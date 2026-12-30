import {
    type gardenIdHeader,
    type raisedBedIdHeader,
    selectedGardenParam,
} from '@gredice/js/gardenSelection';
import type { ApiContext } from '../http/apiRoute';
import { parseGardenDeletionId as parseGardenResourceId } from './gardenDeletionService';

// The selected resource is still untrusted. Resolve the header only for the
// explicit alias, then enforce the same ownership checks as for numeric paths.
export function privateGardenResourceId(
    context: ApiContext,
    segment: string,
    header: typeof gardenIdHeader | typeof raisedBedIdHeader,
) {
    context.header('Cache-Control', 'private, no-store');
    const raw =
        segment === selectedGardenParam ? context.req.header(header) : segment;
    return raw ? parseGardenResourceId(raw) : null;
}
