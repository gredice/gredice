import {
    getAllTimeSlots,
    getDeliveryRequestsWithEvents,
} from '@gredice/storage';
import { Card, CardOverflow } from '@gredice/ui/Card';
import { Stack } from '@gredice/ui/Stack';
import { ListSearch } from '../../../../components/admin/ListSearch';
import { auth } from '../../../../lib/auth/auth';
import { DeliveryGroupReviewProvider } from './DeliveryGroupReviewProvider';
import { DeliveryRequestNoticeProvider } from './DeliveryRequestNoticeProvider';
import { DeliveryRequestsFilters } from './DeliveryRequestsFilters';
import { DeliveryRequestsList } from './DeliveryRequestsList';
import { filterDeliveryRequests } from './deliveryRequestFilters';

export const dynamic = 'force-dynamic';

export default async function AdminDeliveryRequestsPage({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
    await auth(['admin']);
    const [params, requests, timeSlots] = await Promise.all([
        searchParams,
        getDeliveryRequestsWithEvents(),
        getAllTimeSlots(),
    ]);
    const now = new Date();
    const { counts, ...results } = filterDeliveryRequests(
        requests,
        params,
        now,
    );

    return (
        <Stack spacing={4}>
            <DeliveryRequestsFilters
                resultCount={results.visible.length}
                counts={counts}
            />
            <ListSearch placeholder="Kontakt, grad, lokacija ili broj radnje" />
            <DeliveryGroupReviewProvider key={JSON.stringify(params)}>
                <DeliveryRequestNoticeProvider>
                    <Card>
                        <CardOverflow>
                            <DeliveryRequestsList
                                {...results}
                                total={requests.length}
                                timeSlots={timeSlots}
                                now={now}
                            />
                        </CardOverflow>
                    </Card>
                </DeliveryRequestNoticeProvider>
            </DeliveryGroupReviewProvider>
        </Stack>
    );
}
