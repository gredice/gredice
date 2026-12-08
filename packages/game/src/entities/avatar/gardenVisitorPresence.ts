import type { GardenAvatarView } from '../../useGameState';

export type GardenAvatarPresenceState = {
    /**
     * The profile avatar id the visitor wears (`bumblebee`), left out for
     * the default. Only built-in avatars have one; presence never carries a
     * user id or a profile image URL.
     */
    avatar?: string;
    crouchAmount: number;
    grounded: boolean;
    headPitch: number;
    movingSpeed: number;
    position: [number, number, number];
    /** On a seat or in the boat; left out when standing. */
    seated?: boolean;
    view: GardenAvatarView;
    yaw: number;
};

export type GardenVisitorPresence = GardenAvatarPresenceState & {
    id: string;
    updatedAt: number;
};

export type GardenVisitorPresenceController = {
    /**
     * The local player's profile avatar URL, when the host knows it (`null`
     * when signed out). Without it the viewer reads a cached profile.
     */
    localAvatarUrl?: string | null;
    localVisitorId: string;
    onLocalPresenceChange: (presence: GardenAvatarPresenceState) => void;
    visitors: GardenVisitorPresence[];
};
