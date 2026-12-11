import { handleActivityFlush } from '../../../../lib/live/handleActivityFlush';

export const maxDuration = 60;

export function GET(request: Request) {
    return handleActivityFlush(request, false);
}
