import 'server-only';

import {
    getCmsPagesReadyForReviewCount,
    getPendingAchievementsCount,
    getPendingCommunityEditRequestsCount,
    getRaisedBedsWithPlantingsToReview,
    getSetting,
    SettingsKeys,
} from '@gredice/storage';
import { adminRequestCount, adminRequestRead } from './adminRequestReads';

export const getAdminCmsReviewCount = adminRequestCount(
    'navigation.cms-review-count',
    getCmsPagesReadyForReviewCount,
);
export const getAdminPendingAchievementsCount = adminRequestCount(
    'navigation.achievement-count',
    getPendingAchievementsCount,
);
export const getAdminPendingCommunityEditRequestsCount = adminRequestCount(
    'navigation.community-edit-count',
    getPendingCommunityEditRequestsCount,
);
/** Shared by the approvals count and the schedule count. */
export const getAdminPlantingsToReview = adminRequestRead(
    'navigation.plantings-to-review',
    getRaisedBedsWithPlantingsToReview,
);
export const getAdminDashboardQuickActionsSetting = adminRequestRead(
    'navigation.quick-actions-setting',
    () => getSetting(SettingsKeys.DashboardQuickActions),
);
