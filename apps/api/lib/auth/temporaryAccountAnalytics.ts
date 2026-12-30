import { createHash } from 'node:crypto';
import { getPostHogClient } from '../posthog-server';

type GuestEvent =
    | 'temporary_account_created'
    | 'temporary_account_promoted'
    | 'temporary_account_retired_on_login';

export async function trackTemporaryAccount(
    event: GuestEvent,
    temporaryUserId: string,
    provider?: 'password' | 'google' | 'facebook',
) {
    try {
        // Keep the guest funnel independent of registered PostHog profiles.
        const distinctId = createHash('sha256')
            .update(`gredice:guest:${temporaryUserId}`)
            .digest('hex');
        const client = await getPostHogClient({ includeRequestContext: false });
        await client.capture({
            distinctId,
            event,
            properties: {
                $process_person_profile: false,
                $geoip_disable: true,
                deployment_environment: process.env.VERCEL_ENV ?? 'local',
                ...(provider ? { provider } : {}),
            },
        });
    } catch {
        console.warn('Unable to capture temporary account event', { event });
    }
}
