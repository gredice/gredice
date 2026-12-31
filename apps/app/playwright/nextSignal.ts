/** An error with which Next.js opens another page. */
export function nextSignal(digest: string) {
    return Object.assign(new Error(digest), { digest });
}
