import { getAchievementProgress } from '@gredice/js/achievements';
import { initials } from '@gredice/js/initials';
import { Avatar, type AvatarProps } from '../Avatar';
import { AvatarImage } from '../Avatar/AvatarImage';
import { cx } from '../utils';
import { UserLevelBadge } from './UserLevelBadge';

export type UserAvatarProps = {
    avatarUrl?: string | null;
    displayName: string;
    decorativeImage?: boolean;
    animate?: boolean;
    achievementCount?: number;
} & Pick<AvatarProps, 'className' | 'imageSizes' | 'size'>;

export function UserAvatar({
    avatarUrl,
    displayName,
    decorativeImage = false,
    className,
    imageSizes,
    size = 'md',
    animate,
    achievementCount,
}: UserAvatarProps) {
    const mergedClassName = cx(
        animate && 'animate-[avatar-in_300ms_ease-out]',
        className,
    );

    return (
        <Avatar
            className={cx('relative overflow-visible', mergedClassName)}
            size={size}
        >
            <span className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-[inherit]">
                {avatarUrl ? (
                    <AvatarImage
                        alt={decorativeImage ? '' : displayName}
                        size={size}
                        sizes={imageSizes}
                        source={avatarUrl}
                    />
                ) : (
                    initials(displayName)
                )}
            </span>
            {achievementCount !== undefined && (
                <UserLevelBadge
                    level={getAchievementProgress(achievementCount).level}
                    compact={size !== 'lg'}
                    className={cx(
                        'absolute z-10',
                        size === 'lg'
                            ? '-bottom-1.5 -right-1'
                            : '-bottom-1 -right-0.5',
                        size === 'sm' && 'h-3 min-w-3 text-[8px] leading-none',
                    )}
                />
            )}
        </Avatar>
    );
}
