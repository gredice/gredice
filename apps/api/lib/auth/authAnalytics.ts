import { randomUUID } from 'node:crypto';
import { getPostHogClient } from '../posthog-server';

export type AuthProvider = 'password' | 'google' | 'facebook';

export type ProfileField =
    | 'display_name'
    | 'avatar_url'
    | 'birthday'
    | 'birthday_cleared';

type AuthEvent = {
    event:
        | 'user_signed_up'
        | 'user_signup_failed'
        | 'user_verification_email_sent'
        | 'user_email_verified'
        | 'user_logged_in'
        | 'user_logged_out'
        | 'user_auth_method_added'
        | 'user_profile_updated'
        | 'password_reset_requested'
        | 'password_changed';
    provider?: AuthProvider;
    properties?: {
        auth_method?: AuthProvider;
        source?: 'change_password';
        retired_temporary_account?: boolean;
        signup_from_temporary_account?: boolean;
        reason?: 'already_exists';
        trigger?: 'manual' | 'signup';
        verification_method?: 'email_link';
        updated_fields?: ProfileField[];
        birthday_reward_granted?: boolean;
        birthday_reward_late?: boolean;
    };
};

// Only count actions. Never send account identifiers or create a person
// profile that can outlive a login, even when the provider supplies one.
export async function trackAuthEvent({
    event,
    provider,
    properties,
}: AuthEvent) {
    const client = await getPostHogClient({ includeRequestContext: false });
    await client.capture({
        distinctId: randomUUID(),
        event,
        properties: {
            ...properties,
            ...(provider ? { provider } : {}),
            $process_person_profile: false,
            $geoip_disable: true,
        },
    });
}
