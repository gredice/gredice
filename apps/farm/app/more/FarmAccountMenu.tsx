'use client';
import { safeUserDisplayName } from '@gredice/js/userDisplayName';
import { useCurrentUser } from '@gredice/ui/auth';
import { LogoutButton } from '../../components/auth/LogoutButton';
import { isFarmCurrentUser } from '../../components/providers/AuthAppProvider';

export function FarmAccountMenu({
    userId,
    sessionIncarnation,
}: {
    userId: string;
    sessionIncarnation: string;
}) {
    const { data } = useCurrentUser();
    const user =
        isFarmCurrentUser(data?.user) && data.user.id === userId
            ? data.user
            : null;
    return (
        <LogoutButton
            variant="row"
            userId={userId}
            sessionIncarnation={sessionIncarnation}
            displayName={safeUserDisplayName(
                user?.displayName ?? user?.userName,
                'Farmer',
            )}
        />
    );
}
