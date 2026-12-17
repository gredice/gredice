import {
    getEntityTypesOrganizedByCategories,
    getPendingCommunityEditRequestsCount,
} from '@gredice/storage';
import { mainContentId, SkipLink } from '@gredice/ui/SkipLink';
import { UierReview } from '@gredice/ui/UierReview';
import { type PropsWithChildren, Suspense } from 'react';
import {
    AdminDesktopFrame,
    AdminPageCardHeader,
    AdminPageHeaderProvider,
    DesktopNavProvider,
} from '../../components/admin/navigation';
import { AdminClientProvider } from '../../components/admin/providers';
import { AuthAppProvider } from '../../components/providers/AuthAppProvider';
import { auth } from '../../lib/auth/auth';
import {
    getAdminCmsReviewCount,
    getAdminDashboardQuickActionsSetting,
    getAdminPendingAchievementsCount,
} from '../../src/adminNavigationData';
import { getPendingAdminApprovalTaskCount } from '../../src/approvalTasks';
import {
    buildDashboardQuickActionOptions,
    getDashboardQuickActionsFromConfig,
    getDefaultDashboardQuickActions,
} from '../../src/dashboardQuickActions';
import { retrySocialPostAction } from '../(actions)/socialPublishActions';
import { loadKnowledgeNavigation } from './knowledge/knowledgeNavigation';
import { getScheduleUnconfirmedTaskCount } from './schedule/scheduleData';
import { SocialPublishingProvider } from './social-publishing/SocialPublishingProvider';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: PropsWithChildren) {
    const authAdmin = auth.bind(null, ['admin']);
    const { userId } = await authAdmin();

    const [
        { categorizedTypes, uncategorizedTypes, shadowTypes },
        pendingCmsPagesReviewCount,
        pendingAchievementsCount,
        pendingApprovalTasksCount,
        pendingCommunityEditRequestsCount,
        unconfirmedScheduleTasksCount,
        dashboardQuickActionsSetting,
    ] = await Promise.all([
        getEntityTypesOrganizedByCategories(),
        getAdminCmsReviewCount(),
        getAdminPendingAchievementsCount(),
        getPendingAdminApprovalTaskCount(),
        getPendingCommunityEditRequestsCount(),
        getScheduleUnconfirmedTaskCount(),
        getAdminDashboardQuickActionsSetting(),
    ]);

    const quickActionEntityTypes = [
        ...categorizedTypes.flatMap((category) => category.entityTypes),
        ...uncategorizedTypes,
        ...shadowTypes,
    ];
    const quickActionOptions = buildDashboardQuickActionOptions(
        quickActionEntityTypes.map((entityType) => ({
            name: entityType.name,
            label: entityType.label,
            icon: entityType.icon,
        })),
    );
    const configuredQuickActions = getDashboardQuickActionsFromConfig(
        dashboardQuickActionsSetting?.value,
        quickActionOptions,
    );
    const quickActions =
        configuredQuickActions.length > 0
            ? configuredQuickActions
            : getDefaultDashboardQuickActions(quickActionOptions);

    return (
        <AuthAppProvider>
            <SkipLink />
            <UierReview project="app" />
            <SocialPublishingProvider
                key={userId}
                userId={userId}
                retryAction={retrySocialPostAction}
            >
                <AdminClientProvider
                    categorizedTypes={categorizedTypes}
                    uncategorizedTypes={uncategorizedTypes}
                    shadowTypes={shadowTypes}
                    pendingCmsPagesReviewCount={pendingCmsPagesReviewCount}
                    pendingAchievementsCount={pendingAchievementsCount}
                    pendingApprovalTasksCount={pendingApprovalTasksCount}
                    pendingCommunityEditRequestsCount={
                        pendingCommunityEditRequestsCount
                    }
                    unconfirmedScheduleTasksCount={
                        unconfirmedScheduleTasksCount
                    }
                    quickActions={quickActions}
                >
                    <div
                        className="grow bg-secondary/40"
                        data-gredice-admin-shell
                    >
                        <div className="relative h-full min-h-screen">
                            <DesktopNavProvider>
                                <AdminDesktopFrame
                                    loadKnowledgeNavigationAction={
                                        loadKnowledgeNavigation
                                    }
                                >
                                    <div
                                        className="min-h-full border bg-[var(--admin-page-content-background)] p-3 md:rounded-2xl md:p-4"
                                        data-gredice-admin-content-panel
                                    >
                                        <Suspense>
                                            <AdminPageHeaderProvider>
                                                <AdminPageCardHeader />
                                                <main
                                                    id={mainContentId}
                                                    tabIndex={-1}
                                                >
                                                    {children}
                                                </main>
                                            </AdminPageHeaderProvider>
                                        </Suspense>
                                    </div>
                                </AdminDesktopFrame>
                            </DesktopNavProvider>
                        </div>
                    </div>
                </AdminClientProvider>
            </SocialPublishingProvider>
        </AuthAppProvider>
    );
}
