import { Skeleton } from '@gredice/ui/Skeleton';
import { FarmPage } from '../components/FarmPage';
import { FarmPageHeader } from '../components/FarmPageHeader';

export function FarmTodayLoadingState() {
    return (
        <FarmPage
            as="section"
            aria-busy="true"
            aria-label="Učitavanje današnjih zadataka"
        >
            <div aria-hidden="true" className="space-y-4">
                <FarmPageHeader
                    title="Danas"
                    subtitle={<Skeleton className="h-4 w-32" />}
                    actions={<Skeleton className="h-11 w-28 rounded-2xl" />}
                />

                <div
                    className="grid min-h-16 grid-cols-4 items-center rounded-2xl bg-muted p-1"
                    data-today-loading-summary
                >
                    <div
                        className="min-w-0 space-y-1 text-center"
                        data-today-loading-summary-item
                    >
                        <Skeleton className="mx-auto h-5 w-8 max-w-full" />
                        <Skeleton className="mx-auto h-3 w-14 max-w-full" />
                    </div>
                    <div
                        className="min-w-0 space-y-1 text-center"
                        data-today-loading-summary-item
                    >
                        <Skeleton className="mx-auto h-5 w-8 max-w-full" />
                        <Skeleton className="mx-auto h-3 w-16 max-w-full" />
                    </div>
                    <div
                        className="min-w-0 space-y-1 text-center"
                        data-today-loading-summary-item
                    >
                        <Skeleton className="mx-auto h-5 w-10 max-w-full" />
                        <Skeleton className="mx-auto h-3 w-20 max-w-full" />
                    </div>
                    <div
                        className="min-w-0 space-y-1 text-center"
                        data-today-loading-summary-item
                    >
                        <Skeleton className="mx-auto h-5 w-10 max-w-full" />
                        <Skeleton className="mx-auto h-3 w-14 max-w-full" />
                    </div>
                </div>

                <div className="grid items-start gap-5 pt-4 min-[960px]:grid-cols-2">
                    <div
                        className="farm-panel space-y-3 p-4"
                        data-today-loading-task
                    >
                        <div className="flex min-w-0 items-start gap-3">
                            <div className="min-w-0 flex-1 space-y-2">
                                <Skeleton className="h-3 w-24 max-w-full" />
                                <Skeleton className="h-5 w-full" />
                                <Skeleton className="h-5 w-4/5" />
                            </div>
                            <Skeleton className="order-first size-20 shrink-0 rounded-xl" />
                        </div>
                        <div className="flex min-w-0 flex-wrap gap-2">
                            <Skeleton className="h-6 w-16 max-w-full rounded-full" />
                            <Skeleton className="h-6 w-20 max-w-full rounded-full" />
                            <Skeleton className="h-6 w-24 max-w-full rounded-full" />
                        </div>
                        <Skeleton className="h-11 w-full" />
                    </div>
                    <section className="space-y-2">
                        <Skeleton className="h-5 w-40 max-w-full" />
                        <div className="farm-panel space-y-2 p-3">
                            <Skeleton className="h-4 w-3/4 max-w-full" />
                            <Skeleton className="h-3 w-1/2 max-w-full" />
                        </div>
                    </section>
                </div>
            </div>
        </FarmPage>
    );
}
