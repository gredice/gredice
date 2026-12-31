/** Reports a task action as a request, so a test can count it or hold it. */
function taskAction(name: string) {
    return async (...args: unknown[]) => {
        const response = await fetch(`/task-test-action/${name}`, {
            method: 'POST',
            body: JSON.stringify(
                args.map((arg) =>
                    arg instanceof FormData ? Object.fromEntries(arg) : arg,
                ),
            ),
        });
        return response.json();
    };
}

export const acceptOperationAction = taskAction('accept');
export const assignOperationUserAction = taskAction('assign');
export const cancelOperationAction = taskAction('cancel');
export const completeOperation = taskAction('complete');
export const completeOperationWithImageUrls = taskAction('complete');
export const completeOperationsWithImageUrls = taskAction('complete');
export const rescheduleOperationAction = taskAction('reschedule');
export const switchOperationEntityAction = taskAction('switch');
export const verifyOperationAction = taskAction('verify');
