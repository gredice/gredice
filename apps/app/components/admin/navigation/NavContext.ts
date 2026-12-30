'use client';

import type { getEntityTypesOrganizedByCategories } from '@gredice/storage';
import { createContext } from 'react';
import type {
    DashboardQuickActionBadgeCounts,
    DashboardQuickActionOption,
} from '../../../src/dashboardQuickActions';

export type NavContextType = Awaited<
    ReturnType<typeof getEntityTypesOrganizedByCategories>
> &
    DashboardQuickActionBadgeCounts & {
        pendingCommunityEditRequestsCount: number | null;
        quickActions: DashboardQuickActionOption[];
    };

export const NavContext = createContext<NavContextType | undefined>(undefined);
