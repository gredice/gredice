import { useMutation, useQueryClient } from '@tanstack/react-query';
import { claimNewYearAttempt, forgetNewYearAttempt } from './newYearAttempt';
import {
    isNewYearRequestRefused,
    NewYearRequestError,
    type NewYearStatus,
    newYearStatusKey,
    postNewYearStart,
} from './newYearRequests';

/**
 * Asks the server for this person's one show. A retry sends the same
 * attempt, so an answer that got lost on the way does not use the show up.
 * Call `forgetNewYearAttempt` once the show really runs.
 */
export function useStartNewYearShow(userId: string | null) {
    const queryClient = useQueryClient();
    const queryKey = newYearStatusKey(userId);

    const recordStart = async (startedAt: string) => {
        // A status read from before the start must not put it back.
        await queryClient.cancelQueries({ queryKey, exact: true });
        queryClient.setQueryData<NewYearStatus>(
            queryKey,
            (status) =>
                status && {
                    ...status,
                    startedAt: status.startedAt ?? startedAt,
                },
        );
    };

    return useMutation({
        networkMode: 'always',
        retry: false,
        mutationFn: async () => {
            if (!userId) throw new NewYearRequestError(401);
            return postNewYearStart(claimNewYearAttempt(userId));
        },
        onSuccess: ({ startedAt }) => recordStart(startedAt),
        onError: async (error) => {
            if (!userId || !isNewYearRequestRefused(error)) return;
            // Signed out, or the endpoint is away for a moment: the server
            // has not judged the attempt, and it may have recorded it before.
            const isJudged =
                error instanceof NewYearRequestError &&
                error.status !== 401 &&
                error.status !== 404;
            if (isJudged) forgetNewYearAttempt(userId);
            if (error instanceof NewYearRequestError && error.status === 409)
                await recordStart(new Date().toISOString());
            void queryClient.invalidateQueries({ queryKey, exact: true });
        },
    });
}
