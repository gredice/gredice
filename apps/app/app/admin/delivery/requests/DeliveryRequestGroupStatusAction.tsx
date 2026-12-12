'use client';

import { Button } from '@gredice/ui/Button';
import { Navigate } from '@gredice/ui/icons';
import { useContext } from 'react';
import { DeliveryGroupReviewContext } from './DeliveryGroupReviewProvider';
import { getNextDeliveryRequestStatus } from './DeliveryRequestStatusFlow';
import type { DeliveryRequestActionData } from './DeliveryRequestTypes';

export function DeliveryRequestGroupStatusAction({
    title,
    requests,
}: {
    title: string;
    requests: DeliveryRequestActionData[];
}) {
    const review = useContext(DeliveryGroupReviewContext);
    if (
        !review ||
        requests.length < 2 ||
        !requests.some((request) => getNextDeliveryRequestStatus(request.state))
    )
        return null;

    return (
        <Button
            type="button"
            variant="outlined"
            color="neutral"
            size="sm"
            startDecorator={<Navigate className="size-4 shrink-0" />}
            onClick={() => review({ title, requests })}
        >
            Pregled promjena
        </Button>
    );
}
