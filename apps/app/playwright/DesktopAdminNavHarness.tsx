import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { AdminDesktopFrame } from '../components/admin/navigation/AdminDesktopFrame';
import { DesktopNavProvider } from '../components/admin/navigation/DesktopNavProvider';
import { DesktopNavToggle } from '../components/admin/navigation/DesktopNavToggle';
import { NavContext } from '../components/admin/navigation/NavContext';
import {
    buildDashboardQuickActionOptions,
    getDefaultDashboardQuickActions,
} from '../src/dashboardQuickActions';

const quickActions = getDefaultDashboardQuickActions(
    buildDashboardQuickActionOptions([]),
);

export function DesktopAdminNavHarness({
    pathname = '/admin',
    pendingApprovalTasksCount = 119,
}: {
    pathname?: string;
    pendingApprovalTasksCount?: number | null;
} = {}) {
    return (
        <PathnameContext.Provider value={pathname}>
            <NavContext.Provider
                value={{
                    categorizedTypes: [],
                    uncategorizedTypes: [],
                    shadowTypes: [],
                    pendingCmsPagesReviewCount: 0,
                    pendingAchievementsCount: 0,
                    pendingApprovalTasksCount,
                    pendingCommunityEditRequestsCount: 0,
                    unconfirmedScheduleTasksCount: 0,
                    quickActions,
                }}
            >
                <DesktopNavProvider>
                    <AdminDesktopFrame>
                        <main className="min-h-[150vh]">
                            <DesktopNavToggle />
                        </main>
                    </AdminDesktopFrame>
                </DesktopNavProvider>
            </NavContext.Provider>
        </PathnameContext.Provider>
    );
}
