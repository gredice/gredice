/**
 * Saves a value only when it is not the one sent last. While a save runs the
 * loaded value is already old, and the admin may be putting it back.
 */
export function createChangeSaver(loadedValue: string | null) {
    let sent: { value: string | null; hasFailed?: boolean } = {
        value: loadedValue,
    };
    let running = 0;

    return {
        /** Takes over the value of a refreshed page. */
        load(value: string | null) {
            // While a later change is being saved, this is already old again.
            // After a failed save it can be the answer to an earlier one.
            if (running === 0 && (!sent.hasFailed || value === sent.value)) {
                sent = { value };
            }
        },
        async save(value: string | null, send: () => Promise<unknown>) {
            if (value === sent.value && !sent.hasFailed) {
                return;
            }

            const change: typeof sent = { value };
            sent = change;
            running += 1;
            try {
                await send();
            } catch (error) {
                // Only the answer may be lost, with the value already stored.
                // So the next one is sent, whatever it is, unless a later
                // change is already on its way.
                change.hasFailed = true;
                throw error;
            } finally {
                running -= 1;
            }
        },
    };
}
