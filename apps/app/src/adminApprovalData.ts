import 'server-only';

import type {
    getAllOperations,
    getAllRaisedBeds,
    getApprovalRequests,
    getRaisedBedsWithPlantingsToReview,
} from '@gredice/storage';
import { adminRequestCount, adminRequestRead } from './adminRequestReads';
import { countPendingPlantingTasks } from './approvalTaskEligibility';

export function createAdminApprovalData(loaders: {
    requests: () => ReturnType<typeof getApprovalRequests>;
    operations: () => ReturnType<typeof getAllOperations>;
    raisedBeds: () => ReturnType<typeof getAllRaisedBeds>;
    plantingsToReview: () => ReturnType<
        typeof getRaisedBedsWithPlantingsToReview
    >;
}) {
    const getPendingRequests = adminRequestRead(
        'approvals.pending-requests',
        loaders.requests,
    );
    const getPendingOperations = adminRequestRead(
        'approvals.pending-operations',
        loaders.operations,
    );

    const getPendingApprovalData = adminRequestRead(
        'approvals.pending-data',
        async () => {
            const [pendingApprovalRequests, pendingOperations, raisedBeds] =
                await Promise.all([
                    getPendingRequests(),
                    getPendingOperations(),
                    loaders.raisedBeds(),
                ]);
            return { pendingApprovalRequests, pendingOperations, raisedBeds };
        },
    );

    const getPendingAdminApprovalTaskCount = adminRequestCount(
        'approvals.pending-count',
        async () => {
            const [pendingApprovalRequests, pendingOperations, raisedBeds] =
                await Promise.all([
                    getPendingRequests(),
                    getPendingOperations(),
                    loaders.plantingsToReview(),
                ]);
            return (
                pendingApprovalRequests.length +
                pendingOperations.length +
                countPendingPlantingTasks(raisedBeds)
            );
        },
    );

    return { getPendingApprovalData, getPendingAdminApprovalTaskCount };
}
