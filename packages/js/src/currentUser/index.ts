export const expectedUserIdHeader = 'x-gredice-expected-user-id';

// Another tab may have changed the session since the profile was loaded.
// Bind these requests to the cached user without putting their ID in the URL.
export function currentUserRequest(expectedUserId: string) {
    return {
        param: { userId: 'current' },
        header: { [expectedUserIdHeader]: expectedUserId },
    };
}
