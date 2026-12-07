import { AVATAR_OPTIONS } from '@gredice/ui/AvatarSelectionMenu';
import {
    UserAchievementProgress,
    UserAvatar,
    UserLevelBadge,
} from '@gredice/ui/UserAvatar';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { FarmerAvatarsPreview } from './FarmerAvatarsPreview';

const meta = {
    title: 'packages/ui/Data Display/UserAvatar',
    component: UserAvatar,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'UserAvatar displays a user image or initials with optional level badges. Small and medium avatars use compact number-only badges; large avatars include the level icon.',
            },
        },
    },
    args: {
        displayName: 'Ana Kovač',
    },
} satisfies Meta<typeof UserAvatar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Initials: Story = {};

export const Farmers: Story = {
    render: () => <FarmerAvatarsPreview />,
};

export const FarmersDark: Story = {
    render: () => (
        <div className="dark rounded-lg bg-background p-6 text-foreground">
            <FarmerAvatarsPreview />
        </div>
    ),
};

export const Levels: Story = {
    render: () => (
        <div className="flex flex-wrap gap-8 p-4">
            {[0, 1, 3, 10, 21, 34].map((count) => (
                <div key={count} className="space-y-3">
                    <UserAvatar
                        displayName="Ana Kovač"
                        achievementCount={count}
                        size="lg"
                    />
                    <UserAchievementProgress achievementCount={count} />
                </div>
            ))}
        </div>
    ),
};

export const CompactLevels: Story = {
    render: () => (
        <div className="flex flex-wrap items-center gap-8 p-4">
            <UserAvatar
                displayName="Ana Kovač"
                achievementCount={0}
                size="sm"
            />
            <UserAvatar
                displayName="Marko Marić"
                achievementCount={10}
                size="md"
            />
            <UserAvatar
                displayName="Veseli vrtlar"
                avatarUrl="https://cdn.gredice.com/avatars/farmer-female.png"
                achievementCount={21}
                size="lg"
            />
            <UserLevelBadge level={12} />
            <UserAvatar
                displayName="Farmer"
                avatarUrl="https://cdn.gredice.com/avatars/farmer-male.png"
                achievementCount={66}
                size="sm"
            />
            <UserAvatar
                displayName="Farmerka"
                avatarUrl="https://cdn.gredice.com/avatars/farmer-female.png"
                achievementCount={66}
            />
        </div>
    ),
};

export const WithAvatar: Story = {
    args: {
        avatarUrl: 'https://cdn.gredice.com/avatars/farmer-female.png',
    },
};

export const NamedMember: Story = {
    args: {
        avatarUrl: 'https://cdn.gredice.com/avatars/farmer-female.png',
        decorativeImage: true,
        achievementCount: 0,
    },
    render: (args) => (
        <a href="/korisnici/u_demo" className="flex items-center gap-2">
            <UserAvatar {...args} />
            <span>{args.displayName}</span>
        </a>
    ),
};

export const Animated: Story = {
    args: {
        animate: true,
    },
};

export const Sizes: Story = {
    render: () => (
        <div className="flex items-center gap-4">
            <UserAvatar displayName="Ana Kovač" size="sm" />
            <UserAvatar displayName="Ana Kovač" size="md" />
            <UserAvatar displayName="Ana Kovač" size="lg" />
        </div>
    ),
};

/** Built-in portraits at every compact size load the 128px thumbnail. */
export const CompactPortraits: Story = {
    render: () => (
        <div className="space-y-3 p-4">
            {(['sm', 'md', 'lg'] as const).map((size) => (
                <div key={size} className="flex flex-wrap items-center gap-3">
                    {AVATAR_OPTIONS.slice(0, 8).map((option) => (
                        <UserAvatar
                            key={option.id}
                            avatarUrl={option.avatarUrl}
                            displayName={option.label}
                            achievementCount={5}
                            size={size}
                        />
                    ))}
                </div>
            ))}
        </div>
    ),
};

/**
 * Avatars enlarged with a class pass `imageSizes`, so high-density screens
 * load the 512px portrait instead of the thumbnail.
 */
export const EnlargedWithImageSizes: Story = {
    render: () => (
        <div className="flex items-end gap-6 p-4">
            <UserAvatar
                avatarUrl="https://cdn.gredice.com/avatars/bearded-farmer.webp"
                displayName="Bradati farmer"
                achievementCount={21}
                size="lg"
                className="size-20 border-2 border-tertiary text-2xl sm:size-28 sm:text-4xl"
                imageSizes="(min-width: 640px) 112px, 80px"
            />
            <UserAvatar
                avatarUrl="https://cdn.gredice.com/avatars/bearded-farmer.webp"
                displayName="Bradati farmer"
                achievementCount={21}
                size="lg"
            />
        </div>
    ),
};

export const InitialsInColoredParent: Story = {
    render: () => (
        <div className="inline-flex items-center gap-2 rounded-full bg-green-800 px-3 py-2 text-white">
            <UserAvatar displayName="Ana Kovač" size="sm" />
            <span className="text-sm font-medium">Moj vrt</span>
        </div>
    ),
};

export const Collection: Story = {
    render: () => (
        <FarmerAvatarsPreview
            options={AVATAR_OPTIONS}
            heading="Avatari za igru"
        />
    ),
};

export const CollectionDark: Story = {
    render: () => (
        <div className="dark rounded-lg bg-background p-6 text-foreground">
            <FarmerAvatarsPreview
                options={AVATAR_OPTIONS}
                heading="Avatari za igru"
            />
        </div>
    ),
};
