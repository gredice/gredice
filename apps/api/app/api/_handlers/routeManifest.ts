import type { ApiRoute } from '../../../lib/http/apiRoute';
import accountBillingRoutes from './accountBillingRoutes';
import accountDeletionRoutes from './accountDeletionRoutes';
import accountsRoutes from './accountsRoutes';
import adventReminderRoutes from './adventReminderRoutes';
import aiOperationNotesRoutes from './aiOperationNotesRoutes';
import aiSuncokretRoutes from './aiSuncokretRoutes';
import authRoutes from './authRoutes';
import autumnActivityRoutes from './autumnActivityRoutes';
import checkoutRoutes from './checkoutRoutes';
import { getPlantSortVisuals } from './data/plantSortVisualsRoute';
import statisticsRoutes from './data/statisticsRoutes';
import weatherRoutes from './data/weatherRoutes';
import deliveryMobileRoutes from './deliveryMobileRoutes';
import deliveryRoutes from './deliveryRoutes';
import directoriesRoutes from './directoriesRoutes';
import favoritesRoutes from './favoritesRoutes';
import feedbackRoutes from './feedbackRoutes';
import gardenBlockBatchPurchaseRoutes from './gardenBlockBatchPurchaseRoutes';
import gardenPackCatalogueRoutes from './gardenPackCatalogueRoutes';
import gardenPackGroupPlacementRoutes from './gardenPackGroupPlacementRoutes';
import gardenPackLifecycleRoutes from './gardenPackLifecycleRoutes';
import gardenPackPlacementRoutes from './gardenPackPlacementRoutes';
import gardenPacksRoutes from './gardenPacksRoutes';
import gardensRoutes, {
    featuredPublicGardenSummariesRouteDefinition,
    featuredPublicGardensRouteDefinition,
    raisedBedSensorHistoryRouteDefinition,
} from './gardensRoutes';
import inventoryRoutes from './inventoryRoutes';
import { postMcpToken } from './mcpTokenRoutes';
import newsletterRoutes from './newsletterRoutes';
import newsRoutes from './newsRoutes';
import notificationsRoutes from './notificationsRoutes';
import occasionsRoutes from './occasionsRoutes';
import outletRoutes from './outletRoutes';
import pricingRoutes from './pricingRoutes';
import shoppingCartRoutes from './shoppingCartRoutes';
import surveysRoutes from './surveysRoutes';
import usersRoutes from './usersRoutes';
import wallpaperRoutes from './wallpaperRoutes';

function defineRouteManifest<
    const Manifest extends Record<
        string,
        ReadonlyArray<{ method: string; path: string; route: ApiRoute }>
    >,
>(manifest: Manifest) {
    return manifest;
}

export const documentedRoutes = defineRouteManifest({
    mcp: [{ method: 'post', path: '/tokens', route: postMcpToken }],
    auth: [
        {
            method: 'post',
            path: '/acquisition',
            route: authRoutes.postAcquisition,
        },
        { method: 'post', path: '/temporary', route: authRoutes.postTemporary },
        { method: 'post', path: '/login', route: authRoutes.postLogin },
        { method: 'get', path: '/google', route: authRoutes.getGoogle },
        {
            method: 'get',
            path: '/google/callback',
            route: authRoutes.getGoogleCallback,
        },
        { method: 'get', path: '/facebook', route: authRoutes.getFacebook },
        {
            method: 'get',
            path: '/facebook/callback',
            route: authRoutes.getFacebookCallback,
        },
        {
            method: 'get',
            path: '/current-claims',
            route: authRoutes.getCurrentClaims,
        },
        { method: 'get', path: '/last-login', route: authRoutes.getLastLogin },
        {
            method: 'post',
            path: '/change-password',
            route: authRoutes.postChangePassword,
        },
        { method: 'post', path: '/logout', route: authRoutes.postLogout },
        { method: 'post', path: '/register', route: authRoutes.postRegister },
        {
            method: 'post',
            path: '/send-change-password-email',
            route: authRoutes.postSendChangePasswordEmail,
        },
        {
            method: 'post',
            path: '/send-verify-email',
            route: authRoutes.postSendVerifyEmail,
        },
        {
            method: 'post',
            path: '/verify-email',
            route: authRoutes.postVerifyEmail,
        },
    ],
    'ai/suncokret': [
        { method: 'get', path: '/status', route: aiSuncokretRoutes.getStatus },
        { method: 'get', path: '/models', route: aiSuncokretRoutes.getModels },
        {
            method: 'get',
            path: '/conversations',
            route: aiSuncokretRoutes.getConversations,
        },
        {
            method: 'get',
            path: '/conversations/:conversationId',
            route: aiSuncokretRoutes.getConversationsByConversationId,
        },
        { method: 'post', path: '/chat', route: aiSuncokretRoutes.postChat },
    ],
    'ai/operation-notes': [
        { method: 'post', path: '/', route: aiOperationNotesRoutes.postRoot },
    ],
    directories: [
        { method: 'get', path: '/search', route: directoriesRoutes.getSearch },
        { method: 'get', path: '/pages', route: directoriesRoutes.getPages },
        {
            method: 'get',
            path: '/pages/:slug{.+}',
            route: directoriesRoutes.getPagesBySlug,
        },
        {
            method: 'get',
            path: '/entities/:entityType',
            route: directoriesRoutes.getEntitiesByEntityType,
        },
        {
            method: 'get',
            path: '/entities/:entityType/:entityId',
            route: directoriesRoutes.getEntitiesByEntityTypeByEntityId,
        },
        {
            method: 'get',
            path: '/community-edits/entities/:entityType/:entityId/fields',
            route: directoriesRoutes.getCommunityEditsEntitiesByEntityTypeByEntityIdFields,
        },
        {
            method: 'get',
            path: '/community-edits/mine',
            route: directoriesRoutes.getCommunityEditsMine,
        },
        {
            method: 'post',
            path: '/community-edits/entity-suggestions',
            route: directoriesRoutes.postCommunityEditsEntitySuggestions,
        },
        {
            method: 'post',
            path: '/community-edits',
            route: directoriesRoutes.postCommunityEdits,
        },
    ],
    accounts: [
        { method: 'get', path: '/current', route: accountsRoutes.getCurrent },
        {
            method: 'get',
            path: '/current/users',
            route: accountsRoutes.getCurrentUsers,
        },
        {
            method: 'patch',
            path: '/current',
            route: accountsRoutes.patchCurrent,
        },
        {
            method: 'get',
            path: '/current/tutorial-checklist',
            route: accountsRoutes.getCurrentTutorialChecklist,
        },
        {
            method: 'post',
            path: '/current/tutorial-checklist/:taskKey/ready',
            route: accountsRoutes.postCurrentTutorialChecklistByTaskKeyReady,
        },
        {
            method: 'post',
            path: '/current/tutorial-checklist/:taskKey/claim',
            route: accountsRoutes.postCurrentTutorialChecklistByTaskKeyClaim,
        },
        {
            method: 'get',
            path: '/current/referrals',
            route: accountsRoutes.getCurrentReferrals,
        },
        {
            method: 'post',
            path: '/current/referrals/code',
            route: accountsRoutes.postCurrentReferralsCode,
        },
        {
            method: 'post',
            path: '/current/referrals/use',
            route: accountsRoutes.postCurrentReferralsUse,
        },
        {
            method: 'get',
            path: '/current/sunflowers/packages',
            route: accountsRoutes.getCurrentSunflowersPackages,
        },
        {
            method: 'get',
            path: '/current/sunflowers',
            route: accountsRoutes.getCurrentSunflowers,
        },
        {
            method: 'get',
            path: '/current/sunflowers/drops/gardens/:gardenId',
            route: accountsRoutes.getCurrentSunflowersDropsGardensByGardenId,
        },
        {
            method: 'post',
            path: '/current/sunflowers/drops/:spawnId/claim',
            route: accountsRoutes.postCurrentSunflowersDropsBySpawnIdClaim,
        },
        {
            method: 'get',
            path: '/current/achievements',
            route: accountsRoutes.getCurrentAchievements,
        },
        {
            method: 'get',
            path: '/current/sunflowers/daily',
            route: accountsRoutes.getCurrentSunflowersDaily,
        },
        {
            method: 'post',
            path: '/current/sunflowers/daily',
            route: accountsRoutes.postCurrentSunflowersDaily,
        },
        {
            method: 'get',
            path: '/current/invitations',
            route: accountsRoutes.getCurrentInvitations,
        },
        {
            method: 'post',
            path: '/current/invitations',
            route: accountsRoutes.postCurrentInvitations,
        },
        {
            method: 'delete',
            path: '/current/invitations/:invitationId',
            route: accountsRoutes.deleteCurrentInvitationsByInvitationId,
        },
        {
            method: 'post',
            path: '/invitations/accept',
            route: accountsRoutes.postInvitationsAccept,
        },
        {
            method: 'get',
            path: '/invitations/pending',
            route: accountsRoutes.getInvitationsPending,
        },
        { method: 'get', path: '/gardens', route: accountsRoutes.getGardens },
        {
            method: 'put',
            path: '/gardens/default',
            route: accountsRoutes.putGardensDefault,
        },
        { method: 'post', path: '/switch', route: accountsRoutes.postSwitch },
        {
            method: 'delete',
            path: '/',
            route: accountDeletionRoutes.deleteRoot,
        },
        {
            method: 'post',
            path: '/delete-request',
            route: accountDeletionRoutes.postDeleteRequest,
        },
        {
            method: 'get',
            path: '/delete-request',
            route: accountDeletionRoutes.getDeleteRequest,
        },
        {
            method: 'post',
            path: '/delete-preview',
            route: accountDeletionRoutes.postDeletePreview,
        },
        {
            method: 'get',
            path: '/current/billing/invoices',
            route: accountBillingRoutes.getInvoices,
        },
        {
            method: 'get',
            path: '/current/billing/invoices/:invoiceId',
            route: accountBillingRoutes.getInvoicesByInvoiceId,
        },
        {
            method: 'get',
            path: '/current/billing/invoices/:invoiceId/document',
            route: accountBillingRoutes.getInvoicesByInvoiceIdDocument,
        },
        {
            method: 'get',
            path: '/current/billing/receipts/:receiptId/document',
            route: accountBillingRoutes.getReceiptsByReceiptIdDocument,
        },
        {
            method: 'get',
            path: '/current/autumn-activity',
            route: autumnActivityRoutes.getRoot,
        },
        {
            method: 'post',
            path: '/current/autumn-activity/actions',
            route: autumnActivityRoutes.postActions,
        },
        {
            method: 'get',
            path: '/current/garden-packs',
            route: gardenPacksRoutes.getRoot,
        },
        {
            method: 'get',
            path: '/current/garden-packs/:purchaseId',
            route: gardenPacksRoutes.getByPurchaseId,
        },
        {
            method: 'post',
            path: '/current/garden-packs/purchase',
            route: gardenPacksRoutes.postPurchase,
        },
        {
            method: 'get',
            path: '/current/garden-packs/:purchaseId/layouts',
            route: gardenPackGroupPlacementRoutes.getByPurchaseIdLayouts,
        },
        {
            method: 'post',
            path: '/current/garden-packs/:purchaseId/layouts/:layoutId/place',
            route: gardenPackGroupPlacementRoutes.postByPurchaseIdLayoutsByLayoutIdPlace,
        },
        {
            method: 'post',
            path: '/current/garden-packs/:purchaseId/units/:lineId/:unitOrdinal/place',
            route: gardenPackPlacementRoutes.postByPurchaseIdUnitsByLineIdByUnitOrdinalPlace,
        },
        {
            method: 'post',
            path: '/current/garden-packs/:purchaseId/refund',
            route: gardenPackLifecycleRoutes.postByPurchaseIdRefund,
        },
        {
            method: 'post',
            path: '/current/garden-packs/:purchaseId/units/:lineId/:unitOrdinal/retrieve',
            route: gardenPackLifecycleRoutes.postByPurchaseIdUnitsByLineIdByUnitOrdinalRetrieve,
        },
        {
            method: 'get',
            path: '/current/garden-pack-catalogue',
            route: gardenPackCatalogueRoutes.getRoot,
        },
    ],
    users: [
        {
            method: 'get',
            path: '/public/leaderboard',
            route: usersRoutes.getPublicLeaderboard,
        },
        {
            method: 'get',
            path: '/public/:publicId/profile',
            route: usersRoutes.getPublicByPublicIdProfile,
        },
        { method: 'get', path: '/current', route: usersRoutes.getCurrent },
        {
            method: 'get',
            path: '/:userId/logins',
            route: usersRoutes.getByUserIdLogins,
        },
        { method: 'patch', path: '/:userId', route: usersRoutes.patchByUserId },
    ],
    favorites: [
        { method: 'get', path: '/', route: favoritesRoutes.getRoot },
        { method: 'put', path: '/', route: favoritesRoutes.putRoot },
    ],
    gardens: [
        { method: 'get', path: '/', route: gardensRoutes.getRoot },
        { method: 'post', path: '/', route: gardensRoutes.postRoot },
        { method: 'get', path: '/public', route: gardensRoutes.getPublic },
        { method: 'get', path: '/likes', route: gardensRoutes.getLikes },
        {
            method: 'put',
            path: '/:gardenId/like',
            route: gardensRoutes.putByGardenIdLike,
        },
        {
            method: 'get',
            path: '/:gardenId/operations',
            route: gardensRoutes.getByGardenIdOperations,
        },
        {
            method: 'get',
            path: '/:gardenId/raised-bed-notifications',
            route: gardensRoutes.getByGardenIdRaisedBedNotifications,
        },
        {
            method: 'put',
            path: '/:gardenId/raised-bed-notifications/:notificationId/dismiss',
            route: gardensRoutes.putByGardenIdRaisedBedNotificationsByNotificationIdDismiss,
        },
        {
            method: 'get',
            path: '/:gardenId/detailed-inspection-reports',
            route: gardensRoutes.getByGardenIdDetailedInspectionReports,
        },
        {
            method: 'post',
            path: '/:gardenId/detailed-inspection-reports/seen',
            route: gardensRoutes.postByGardenIdDetailedInspectionReportsSeen,
        },
        {
            method: 'post',
            path: '/:gardenId/operations/:operationId/reschedule',
            route: gardensRoutes.postByGardenIdOperationsByOperationIdReschedule,
        },
        {
            method: 'post',
            path: '/:gardenId/operations/:operationId/cancel',
            route: gardensRoutes.postByGardenIdOperationsByOperationIdCancel,
        },
        {
            method: 'put',
            path: '/:gardenId/preview',
            route: gardensRoutes.putByGardenIdPreview,
        },
        {
            method: 'get',
            path: '/:gardenId',
            route: gardensRoutes.getByGardenId,
        },
        {
            method: 'get',
            path: '/:gardenId/public',
            route: gardensRoutes.getByGardenIdPublic,
        },
        {
            method: 'post',
            path: '/:gardenId/public/visitors',
            route: gardensRoutes.postByGardenIdPublicVisitors,
        },
        {
            method: 'patch',
            path: '/:gardenId',
            route: gardensRoutes.patchByGardenId,
        },
        {
            method: 'delete',
            path: '/:gardenId',
            route: gardensRoutes.deleteByGardenId,
        },
        {
            method: 'patch',
            path: '/:gardenId/stacks',
            route: gardensRoutes.patchByGardenIdStacks,
        },
        {
            method: 'post',
            path: '/:gardenId/blocks/:blockId/store-in-garden-box',
            route: gardensRoutes.postByGardenIdBlocksByBlockIdStoreInGardenBox,
        },
        {
            method: 'get',
            path: '/:gardenId/blocks/:blockId/open-gift-box',
            route: gardensRoutes.getByGardenIdBlocksByBlockIdOpenGiftBox,
        },
        {
            method: 'post',
            path: '/:gardenId/blocks/:blockId/open-gift-box',
            route: gardensRoutes.postByGardenIdBlocksByBlockIdOpenGiftBox,
        },
        {
            method: 'post',
            path: '/:gardenId/blocks',
            route: gardensRoutes.postByGardenIdBlocks,
        },
        {
            method: 'put',
            path: '/:gardenId/blocks/:blockId',
            route: gardensRoutes.putByGardenIdBlocksByBlockId,
        },
        {
            method: 'delete',
            path: '/:gardenId/blocks/:blockId',
            route: gardensRoutes.deleteByGardenIdBlocksByBlockId,
        },
        {
            method: 'get',
            path: '/:gardenId/raised-beds',
            route: gardensRoutes.getByGardenIdRaisedBeds,
        },
        {
            method: 'get',
            path: '/:gardenId/raised-beds/:raisedBedId',
            route: gardensRoutes.getByGardenIdRaisedBedsByRaisedBedId,
        },
        {
            method: 'patch',
            path: '/:gardenId/raised-beds/:raisedBedId',
            route: gardensRoutes.patchByGardenIdRaisedBedsByRaisedBedId,
        },
        {
            method: 'post',
            path: '/:gardenId/raised-beds/:raisedBedId/abandon',
            route: gardensRoutes.postByGardenIdRaisedBedsByRaisedBedIdAbandon,
        },
        {
            method: 'get',
            path: '/:gardenId/raised-beds/:raisedBedId/diary-entries',
            route: gardensRoutes.getByGardenIdRaisedBedsByRaisedBedIdDiaryEntries,
        },
        {
            method: 'get',
            path: '/:gardenId/raised-beds/:raisedBedId/ai-history',
            route: gardensRoutes.getByGardenIdRaisedBedsByRaisedBedIdAiHistory,
        },
        {
            method: 'post',
            path: '/:gardenId/raised-beds/:raisedBedId/analyze-image',
            route: gardensRoutes.postByGardenIdRaisedBedsByRaisedBedIdAnalyzeImage,
        },
        {
            method: 'get',
            path: '/:gardenId/raised-beds/:raisedBedId/sensors',
            route: gardensRoutes.getByGardenIdRaisedBedsByRaisedBedIdSensors,
        },
        {
            method: 'get',
            path: '/:gardenId/raised-beds/:raisedBedId/plantings/:plantingId/diary-entries',
            route: gardensRoutes.getByGardenIdRaisedBedsByRaisedBedIdPlantingsByPlantingIdDiaryEntries,
        },
        {
            method: 'post',
            path: '/:gardenId/raised-beds/:raisedBedId/plantings/:plantingId/reschedule',
            route: gardensRoutes.postByGardenIdRaisedBedsByRaisedBedIdPlantingsByPlantingIdReschedule,
        },
        {
            method: 'post',
            path: '/:gardenId/raised-beds/:raisedBedId/plantings/:plantingId/cancel',
            route: gardensRoutes.postByGardenIdRaisedBedsByRaisedBedIdPlantingsByPlantingIdCancel,
        },
        {
            method: 'post',
            path: '/:gardenId/raised-beds/:raisedBedId/fields/:positionIndex/reschedule',
            route: gardensRoutes.postByGardenIdRaisedBedsByRaisedBedIdFieldsByPositionIndexReschedule,
        },
        {
            method: 'post',
            path: '/:gardenId/raised-beds/:raisedBedId/fields/:positionIndex/cancel',
            route: gardensRoutes.postByGardenIdRaisedBedsByRaisedBedIdFieldsByPositionIndexCancel,
        },
        {
            method: 'patch',
            path: '/:gardenId/raised-beds/:raisedBedId/fields/:positionIndex',
            route: gardensRoutes.patchByGardenIdRaisedBedsByRaisedBedIdFieldsByPositionIndex,
        },
        {
            method: 'post',
            path: '/:gardenId/raised-beds/:raisedBedId/fields/:positionIndex/sandbox-plant',
            route: gardensRoutes.postByGardenIdRaisedBedsByRaisedBedIdFieldsByPositionIndexSandboxPlant,
        },
        {
            method: 'delete',
            path: '/:gardenId/raised-beds/:raisedBedId/fields/:positionIndex',
            route: gardensRoutes.deleteByGardenIdRaisedBedsByRaisedBedIdFieldsByPositionIndex,
        },
        {
            method: 'post',
            path: '/:gardenId/raised-beds/:raisedBedId/fields/:positionIndex/analyze-image',
            route: gardensRoutes.postByGardenIdRaisedBedsByRaisedBedIdFieldsByPositionIndexAnalyzeImage,
        },
        {
            method: 'get',
            path: '/:gardenId/raised-beds/:raisedBedId/fields/:positionIndex/diary-entries',
            route: gardensRoutes.getByGardenIdRaisedBedsByRaisedBedIdFieldsByPositionIndexDiaryEntries,
        },
        {
            method: 'get',
            path: '/public/featured',
            route: featuredPublicGardensRouteDefinition,
        },
        {
            method: 'get',
            path: '/public/featured/summaries',
            route: featuredPublicGardenSummariesRouteDefinition,
        },
        {
            method: 'post',
            path: '/:gardenId/blocks/batch',
            route: gardenBlockBatchPurchaseRoutes.postByGardenIdBlocksBatch,
        },
        {
            method: 'get',
            path: '/:gardenId/raised-beds/:raisedBedId/sensors/:sensorId/:type',
            route: raisedBedSensorHistoryRouteDefinition,
        },
    ],
    feedback: [
        { method: 'get', path: '/', route: feedbackRoutes.getRoot },
        { method: 'post', path: '/', route: feedbackRoutes.postRoot },
        {
            method: 'patch',
            path: '/:feedbackId',
            route: feedbackRoutes.patchByFeedbackId,
        },
    ],
    occasions: [
        { method: 'get', path: '/', route: occasionsRoutes.getRoot },
        { method: 'get', path: '/advent', route: occasionsRoutes.getAdvent },
        {
            method: 'get',
            path: '/advent/calendar-2025',
            route: occasionsRoutes.getAdventCalendar2025,
        },
        {
            method: 'post',
            path: '/advent/calendar-2025/open',
            route: occasionsRoutes.postAdventCalendar2025Open,
        },
        {
            method: 'get',
            path: '/advent/active',
            route: occasionsRoutes.getAdventActive,
        },
        {
            method: 'get',
            path: '/advent/campaigns/:campaignId',
            route: occasionsRoutes.getAdventCampaignsByCampaignId,
        },
        {
            method: 'post',
            path: '/advent/campaigns/:campaignId/open',
            route: occasionsRoutes.postAdventCampaignsByCampaignIdOpen,
        },
        {
            method: 'get',
            path: '/new-year',
            route: occasionsRoutes.getNewYear,
        },
        {
            method: 'post',
            path: '/new-year/start',
            route: occasionsRoutes.postNewYearStart,
        },
        {
            method: 'get',
            path: '/new-year/recap',
            route: occasionsRoutes.getNewYearRecap,
        },
    ],
    'advent-reminders': [
        {
            method: 'get',
            path: '/:campaignId',
            route: adventReminderRoutes.getByCampaignId,
        },
        {
            method: 'put',
            path: '/:campaignId',
            route: adventReminderRoutes.putByCampaignId,
        },
    ],
    inventory: [
        { method: 'get', path: '/', route: inventoryRoutes.getRoot },
        {
            method: 'get',
            path: '/garden-boxes/:gardenId/:blockId',
            route: inventoryRoutes.getGardenBoxesByGardenIdByBlockId,
        },
        {
            method: 'put',
            path: '/garden-boxes/:gardenId/:blockId',
            route: inventoryRoutes.putGardenBoxesByGardenIdByBlockId,
        },
        {
            method: 'post',
            path: '/advent/:gardenId/items/block/:entityId/place',
            route: inventoryRoutes.postAdventByGardenIdItemsBlockByEntityIdPlace,
        },
        {
            method: 'post',
            path: '/garden-boxes/:gardenId/:blockId/items/block/:entityId/place',
            route: inventoryRoutes.postGardenBoxesByGardenIdByBlockIdItemsBlockByEntityIdPlace,
        },
    ],
    'shopping-cart': [
        {
            method: 'get',
            path: '/harvest-schedule',
            route: shoppingCartRoutes.getHarvestSchedule,
        },
        { method: 'get', path: '/', route: shoppingCartRoutes.getRoot },
        { method: 'post', path: '/', route: shoppingCartRoutes.postRoot },
        { method: 'delete', path: '/', route: shoppingCartRoutes.deleteRoot },
    ],
    checkout: [
        {
            method: 'get',
            path: '/sunflower-packages',
            route: checkoutRoutes.getSunflowerPackages,
        },
        {
            method: 'post',
            path: '/checkout',
            route: checkoutRoutes.postCheckout,
        },
        {
            method: 'post',
            path: '/sunflower-packages/:code',
            route: checkoutRoutes.postSunflowerPackagesByCode,
        },
        {
            method: 'delete',
            path: '/checkout/:sessionId',
            route: checkoutRoutes.deleteCheckoutBySessionId,
        },
    ],
    delivery: [
        {
            method: 'get',
            path: '/addresses',
            route: deliveryRoutes.getAddresses,
        },
        {
            method: 'post',
            path: '/addresses',
            route: deliveryRoutes.postAddresses,
        },
        {
            method: 'patch',
            path: '/addresses/:id',
            route: deliveryRoutes.patchAddressesById,
        },
        {
            method: 'delete',
            path: '/addresses/:id',
            route: deliveryRoutes.deleteAddressesById,
        },
        {
            method: 'get',
            path: '/pickup-locations',
            route: deliveryRoutes.getPickupLocations,
        },
        { method: 'get', path: '/slots', route: deliveryRoutes.getSlots },
        { method: 'get', path: '/requests', route: deliveryRoutes.getRequests },
        {
            method: 'post',
            path: '/requests',
            route: deliveryRoutes.postRequests,
        },
        {
            method: 'patch',
            path: '/requests/:id/cancel',
            route: deliveryRoutes.patchRequestsByIdCancel,
        },
        {
            method: 'post',
            path: '/mobile/v1/auth/token',
            route: deliveryMobileRoutes.postAuthToken,
        },
        {
            method: 'post',
            path: '/mobile/v1/auth/refresh',
            route: deliveryMobileRoutes.postAuthRefresh,
        },
        {
            method: 'post',
            path: '/mobile/v1/auth/revoke',
            route: deliveryMobileRoutes.postAuthRevoke,
        },
        {
            method: 'get',
            path: '/mobile/v1/active-route',
            route: deliveryMobileRoutes.getActiveRoute,
        },
    ],
    data: [
        {
            method: 'get',
            path: '/plant-sort-visuals',
            route: getPlantSortVisuals,
        },
        { method: 'get', path: '/weather', route: weatherRoutes.getRoot },
        { method: 'get', path: '/weather/now', route: weatherRoutes.getNow },
        { method: 'get', path: '/weather/sky', route: weatherRoutes.getSky },
        {
            method: 'get',
            path: '/weather/alerts',
            route: weatherRoutes.getAlerts,
        },
        {
            method: 'get',
            path: '/weather/history',
            route: weatherRoutes.getHistory,
        },
        {
            method: 'get',
            path: '/weather/history/range',
            route: weatherRoutes.getHistoryRange,
        },
        {
            method: 'get',
            path: '/statistics/plants',
            route: statisticsRoutes.getPlants,
        },
    ],
    notifications: [
        {
            method: 'post',
            path: '/campaigns/preview',
            route: notificationsRoutes.postCampaignsPreview,
        },
        {
            method: 'post',
            path: '/campaigns',
            route: notificationsRoutes.postCampaigns,
        },
        {
            method: 'get',
            path: '/campaigns/:id',
            route: notificationsRoutes.getCampaignsById,
        },
        {
            method: 'post',
            path: '/campaigns/:id/preview',
            route: notificationsRoutes.postCampaignsByIdPreview,
        },
        {
            method: 'post',
            path: '/campaigns/:id/enqueue',
            route: notificationsRoutes.postCampaignsByIdEnqueue,
        },
        {
            method: 'post',
            path: '/campaigns/:id/cancel',
            route: notificationsRoutes.postCampaignsByIdCancel,
        },
        { method: 'get', path: '/', route: notificationsRoutes.getRoot },
        { method: 'put', path: '/', route: notificationsRoutes.putRoot },
        { method: 'patch', path: '/:id', route: notificationsRoutes.patchById },
        {
            method: 'get',
            path: '/preferences',
            route: notificationsRoutes.getPreferences,
        },
        {
            method: 'put',
            path: '/preferences',
            route: notificationsRoutes.putPreferences,
        },
        {
            method: 'post',
            path: '/devices',
            route: notificationsRoutes.postDevices,
        },
        {
            method: 'get',
            path: '/devices',
            route: notificationsRoutes.getDevices,
        },
        {
            method: 'patch',
            path: '/devices/:id',
            route: notificationsRoutes.patchDevicesById,
        },
        {
            method: 'delete',
            path: '/devices/:id',
            route: notificationsRoutes.deleteDevicesById,
        },
        {
            method: 'get',
            path: '/push-status',
            route: notificationsRoutes.getPushStatus,
        },
        {
            method: 'post',
            path: '/events',
            route: notificationsRoutes.postEvents,
        },
        { method: 'post', path: '/test', route: notificationsRoutes.postTest },
    ],
    surveys: [
        {
            method: 'get',
            path: '/assignments',
            route: surveysRoutes.getAssignments,
        },
        {
            method: 'get',
            path: '/assignments/:assignmentId',
            route: surveysRoutes.getAssignmentsByAssignmentId,
        },
        {
            method: 'post',
            path: '/assignments/:assignmentId/start',
            route: surveysRoutes.postAssignmentsByAssignmentIdStart,
        },
        {
            method: 'post',
            path: '/assignments/:assignmentId/submit',
            route: surveysRoutes.postAssignmentsByAssignmentIdSubmit,
        },
        { method: 'get', path: '/admin', route: surveysRoutes.getAdmin },
        {
            method: 'post',
            path: '/admin/definitions',
            route: surveysRoutes.postAdminDefinitions,
        },
        {
            method: 'post',
            path: '/admin/delivery-satisfaction/seed',
            route: surveysRoutes.postAdminDeliverySatisfactionSeed,
        },
        {
            method: 'post',
            path: '/admin/audience/preview',
            route: surveysRoutes.postAdminAudiencePreview,
        },
        {
            method: 'post',
            path: '/admin/sends',
            route: surveysRoutes.postAdminSends,
        },
        {
            method: 'get',
            path: '/admin/:surveyId',
            route: surveysRoutes.getAdminBySurveyId,
        },
        {
            method: 'post',
            path: '/admin/:surveyId/versions',
            route: surveysRoutes.postAdminBySurveyIdVersions,
        },
        {
            method: 'post',
            path: '/admin/:surveyId/versions/:versionId/publish',
            route: surveysRoutes.postAdminBySurveyIdVersionsByVersionIdPublish,
        },
        {
            method: 'post',
            path: '/admin/:surveyId/archive',
            route: surveysRoutes.postAdminBySurveyIdArchive,
        },
        {
            method: 'get',
            path: '/admin/:surveyId/results',
            route: surveysRoutes.getAdminBySurveyIdResults,
        },
    ],
    newsletter: [
        {
            method: 'post',
            path: '/subscribe',
            route: newsletterRoutes.postSubscribe,
        },
    ],
    news: [
        { method: 'get', path: '/blog', route: newsRoutes.getBlog },
        {
            method: 'get',
            path: '/blog/:slug{.+}',
            route: newsRoutes.getBlogBySlug,
        },
        { method: 'get', path: '/changelog', route: newsRoutes.getChangelog },
        {
            method: 'get',
            path: '/changelog/:slug{.+}',
            route: newsRoutes.getChangelogBySlug,
        },
    ],
    outlet: [
        { method: 'get', path: '/offers', route: outletRoutes.getOffers },
        {
            method: 'get',
            path: '/offers/:offerId',
            route: outletRoutes.getOffersByOfferId,
        },
    ],
    pricing: [{ method: 'get', path: '/', route: pricingRoutes.getRoot }],
    wallpapers: [
        {
            method: 'post',
            path: '/macos-dynamic/uploads',
            route: wallpaperRoutes.postMacosDynamicUploads,
        },
        {
            method: 'post',
            path: '/macos-dynamic',
            route: wallpaperRoutes.postMacosDynamic,
        },
        {
            method: 'delete',
            path: '/macos-dynamic',
            route: wallpaperRoutes.deleteMacosDynamic,
        },
    ],
});
