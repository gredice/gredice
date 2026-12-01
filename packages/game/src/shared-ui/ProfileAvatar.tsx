import type { AvatarProps } from '@gredice/ui/Avatar';
import { UserAvatar } from '@gredice/ui/UserAvatar';
import { cx } from '@gredice/ui/utils';
import { useCurrentUser } from '../hooks/useCurrentUser';

export function ProfileAvatar({
    variant,
    className,
    size,
}: { variant?: 'transparentOnMobile' | 'normal' } & Pick<
    AvatarProps,
    'size' | 'className'
>) {
    const currentUser = useCurrentUser();

    return (
        <UserAvatar
            avatarUrl={currentUser.data?.avatarUrl}
            achievementCount={currentUser.data?.achievementCount}
            displayName={currentUser.data?.displayName ?? ''}
            className={cx(
                // The muted fill is near black at night; a lit slate disc
                // reads as an avatar token instead of a hole in the card.
                variant === 'transparentOnMobile'
                    ? 'select-none border-none bg-transparent md:bg-muted md:border dark:md:bg-accent'
                    : 'dark:bg-accent',
                className,
            )}
            size={size}
        />
    );
}
