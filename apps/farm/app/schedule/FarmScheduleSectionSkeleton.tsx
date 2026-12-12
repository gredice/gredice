import { Skeleton } from '@gredice/ui/Skeleton';

export function FarmScheduleSectionSkeleton() {
    return (
        <div className="space-y-3">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
    );
}
