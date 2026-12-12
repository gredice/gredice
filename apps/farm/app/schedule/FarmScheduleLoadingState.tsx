import { Skeleton } from '@gredice/ui/Skeleton';
import { FarmPage } from '../../components/FarmPage';
import { FarmPageHeader } from '../../components/FarmPageHeader';
import { FarmScheduleSectionSkeleton } from './FarmScheduleSectionSkeleton';

export function FarmScheduleLoadingState() {
    return (
        <FarmPage aria-busy>
            <FarmPageHeader
                title="Raspored"
                titleClassName="max-[360px]:text-[1.35rem]"
                actions={<Skeleton className="h-11 w-40 rounded-xl" />}
            />
            <Skeleton className="h-[7.5rem] w-full rounded-2xl" />
            <FarmScheduleSectionSkeleton />
            <FarmScheduleSectionSkeleton />
        </FarmPage>
    );
}
