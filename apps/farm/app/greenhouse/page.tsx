import {
    type EntityStandardized,
    getEntitiesFormatted,
    getFarmUserRaisedBeds,
    getRaisedBedPlantOccupancy,
    isRaisedBedPlantInGreenhouse,
} from '@gredice/storage';
import { AuthProtectedSection, SignedOut } from '@gredice/ui/auth/server';
import LoginDialog from '../../components/auth/LoginDialog';
import { auth } from '../../lib/auth/auth';
import {
    type BedSearchParams,
    bedFilters,
    getPlantPreview,
} from '../raised-beds/plantPresentation';
import {
    isOpenOperation,
    matchesPlantOperation,
} from '../raised-beds/plantTasks';
import { getPhysicalPositionOffset } from '../raised-beds/raisedBedPositionOrder';
import { getFarmScheduleOperations } from '../schedule/scheduleData';
import { SEEDLING_TRANSPLANTING_OPERATION_ENTITY_ID } from '../schedule/scheduleOperationPresentation';
import { GreenhouseView } from './GreenhouseView';
import { daysSinceSowing } from './greenhouseModel';

export const dynamic = 'force-dynamic';

type PageProps = { searchParams: Promise<BedSearchParams> };

async function GreenhousePageContent({ searchParams }: PageProps) {
    const { userId } = await auth(['farmer', 'admin']);
    const [raisedBeds, plantSorts, operations, params] = await Promise.all([
        getFarmUserRaisedBeds(userId),
        getEntitiesFormatted<EntityStandardized>('plantSort'),
        getFarmScheduleOperations(userId).catch(() => null),
        searchParams,
    ]);
    const plantSortById = new Map(plantSorts?.map((sort) => [sort.id, sort]));
    const transplants = operations?.filter(
        (operation) =>
            operation.entityId === SEEDLING_TRANSPLANTING_OPERATION_ENTITY_ID &&
            isOpenOperation(operation),
    );
    const today = new Date();
    const items = raisedBeds.flatMap((bed) => {
        const offset = getPhysicalPositionOffset(bed, raisedBeds);
        return getRaisedBedPlantOccupancy(bed)
            .filter(isRaisedBedPlantInGreenhouse)
            .map((plant) => ({
                ...getPlantPreview(
                    plant,
                    plantSortById.get(plant.plantSortId),
                    true,
                    offset,
                ),
                bedId: bed.id,
                physicalId: bed.physicalId,
                bedName: bed.name,
                hasSproutedDate: Boolean(plant.plantGrowthDate),
                days: daysSinceSowing(plant.plantSowDate, today),
                transplant:
                    bed.status !== 'abandoned' &&
                    Boolean(
                        transplants?.some(
                            (operation) =>
                                operation.raisedBedId === bed.id &&
                                matchesPlantOperation(operation, plant),
                        ),
                    ),
            }));
    });
    return (
        <GreenhouseView
            items={items}
            initialFilters={bedFilters(params)}
            tasksUnavailable={!operations}
        />
    );
}

export default function GreenhousePage(props: PageProps) {
    const authFarmer = auth.bind(null, ['farmer', 'admin']);
    return (
        <>
            <AuthProtectedSection auth={authFarmer}>
                <GreenhousePageContent {...props} />
            </AuthProtectedSection>
            <SignedOut auth={authFarmer}>
                <LoginDialog />
            </SignedOut>
        </>
    );
}
