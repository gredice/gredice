import {
    GameBasketIcon,
    GameBlocksIcon,
    GameBlossomIcon,
    GameCalendarIcon,
    GameCameraIcon,
    GameCommunityIcon,
    GameDeliveryIcon,
    GameGardenIcon,
    GameHarvestIcon,
    GameHeartIcon,
    GameHistoryIcon,
    GameIdeaIcon,
    GameRaisedBedSimpleIcon,
    GameSantaHatIcon,
    GameSeedlingIcon,
    GameSeedPacketIcon,
    GameShovelIcon,
    GameSunflowerIcon,
    GameTasksIcon,
    GameTrophyIcon,
    GameWaterIcon,
} from '@gredice/ui/GameIcons';
import type { ComponentType, SVGProps } from 'react';
import type { GameTone } from '../../shared-ui/game-pieces/GamePieces';
import type { NewYearRecapFactId } from './newYearRecapContent';

/** The artwork of each fact, on a medallion in the tone of its meaning. */
export const newYearRecapIcons: Record<
    NewYearRecapFactId,
    { Icon: ComponentType<SVGProps<SVGSVGElement>>; tone: GameTone }
> = {
    plantsSown: { Icon: GameSeedlingIcon, tone: 'grass' },
    plantKinds: { Icon: GameSeedPacketIcon, tone: 'grass' },
    topPlant: { Icon: GameBlossomIcon, tone: 'grass' },
    raisedBeds: { Icon: GameRaisedBedSimpleIcon, tone: 'cream' },
    blocksPlaced: { Icon: GameBlocksIcon, tone: 'cream' },
    waterings: { Icon: GameWaterIcon, tone: 'water' },
    careTasks: { Icon: GameTasksIcon, tone: 'grass' },
    weedings: { Icon: GameShovelIcon, tone: 'cream' },
    photos: { Icon: GameCameraIcon, tone: 'cream' },
    busiestMonth: { Icon: GameCalendarIcon, tone: 'cream' },
    suncokretQuestions: { Icon: GameIdeaIcon, tone: 'sunflower' },
    harvests: { Icon: GameHarvestIcon, tone: 'sunflower' },
    deliveries: { Icon: GameDeliveryIcon, tone: 'cream' },
    pickups: { Icon: GameBasketIcon, tone: 'cream' },
    activeDays: { Icon: GameGardenIcon, tone: 'grass' },
    longestStreak: { Icon: GameHistoryIcon, tone: 'cream' },
    sunflowersEarned: { Icon: GameSunflowerIcon, tone: 'sunflower' },
    achievements: { Icon: GameTrophyIcon, tone: 'sunflower' },
    adventDays: { Icon: GameSantaHatIcon, tone: 'cream' },
    gardenLikes: { Icon: GameHeartIcon, tone: 'cream' },
    communityEdits: { Icon: GameCommunityIcon, tone: 'cream' },
};
