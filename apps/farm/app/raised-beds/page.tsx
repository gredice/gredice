import {
    type EntityStandardized,
    getApprovalRequests,
    getEntitiesFormatted,
    getFarmUserRaisedBeds,
} from '@gredice/storage';
import { AuthProtectedSection, SignedOut } from '@gredice/ui/auth/server';
import LoginDialog from '../../components/auth/LoginDialog';
import { auth } from '../../lib/auth/auth';
import { getFarmScheduleOperations } from '../schedule/scheduleData';
import { type BedSearchParams, bedFilters } from './plantPresentation';
import { isOpenOperation } from './plantTasks';
import { RaisedBedsOverview } from './RaisedBedsOverview';
import { getFieldPreviews } from './raisedBedFieldPreviews';
import { getPhysicalPositionOffset } from './raisedBedPositionOrder';

export const dynamic = 'force-dynamic';

type PageProps = { searchParams: Promise<BedSearchParams> };

async function RaisedBedsPageContent({ searchParams }: PageProps) {
    const { userId } = await auth(['farmer', 'admin']);
    const [raisedBeds, plantSorts, requests, operations, params] =
        await Promise.all([
            getFarmUserRaisedBeds(userId),
            getEntitiesFormatted<EntityStandardized>('plantSort'),
            getApprovalRequests({ status: 'pending' }).catch(() => null),
            getFarmScheduleOperations(userId).catch(() => null),
            searchParams,
        ]);
    const activeRaisedBeds = raisedBeds.filter(
        (raisedBed) =>
            raisedBed.status === 'active' && Boolean(raisedBed.physicalId),
    );
    const openByBed = Map.groupBy(
        (operations ?? []).filter(isOpenOperation),
        (operation) => operation.raisedBedId,
    );
    const sorts = new Map(plantSorts?.map((sort) => [sort.id, sort]));
    return (
        <RaisedBedsOverview
            initialFilters={bedFilters(params)}
            requestsUnavailable={!requests}
            tasksUnavailable={!operations}
            raisedBeds={activeRaisedBeds.map((raisedBed) => ({
                id: raisedBed.id,
                physicalId: raisedBed.physicalId,
                name: raisedBed.name,
                ...getFieldPreviews(
                    raisedBed,
                    sorts,
                    requests ?? [],
                    openByBed.get(raisedBed.id)?.length ?? 0,
                    getPhysicalPositionOffset(raisedBed, raisedBeds),
                ),
            }))}
        />
    );
}

export default async function RaisedBedsPage(props: PageProps) {
    const authFarmer = auth.bind(null, ['farmer', 'admin']);
    return (
        <>
            <AuthProtectedSection auth={authFarmer}>
                <RaisedBedsPageContent {...props} />
            </AuthProtectedSection>
            <SignedOut auth={authFarmer}>
                <LoginDialog />
            </SignedOut>
        </>
    );
}
