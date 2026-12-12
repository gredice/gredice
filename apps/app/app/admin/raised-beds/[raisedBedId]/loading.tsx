import { Skeleton } from '@gredice/ui/Skeleton';
import { Stack } from '@gredice/ui/Stack';

export default function RaisedBedLoading() {
    return (
        <Stack aria-label="Učitavanje gredice" role="status" spacing={4}>
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-80 w-full" />
            <div className="grid gap-4 lg:grid-cols-2">
                <Skeleton className="h-96" />
                <Skeleton className="h-96" />
            </div>
        </Stack>
    );
}
