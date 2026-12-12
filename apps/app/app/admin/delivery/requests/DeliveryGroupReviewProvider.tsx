'use client';

import { createContext, type ReactNode, useState } from 'react';
import { DeliveryGroupReviewModal } from './DeliveryGroupReviewModal';
import type { DeliveryRequestActionData } from './DeliveryRequestTypes';

type Review = {
    title: string;
    requests: DeliveryRequestActionData[];
};

export const DeliveryGroupReviewContext = createContext<
    ((review: Review) => void) | null
>(null);

// The group may disappear from the filtered list when the action revalidates it.
// Keep the review and its results mounted independently of that list item.
export function DeliveryGroupReviewProvider({
    children,
}: {
    children: ReactNode;
}) {
    const [review, setReview] = useState<Review>();
    return (
        <DeliveryGroupReviewContext value={setReview}>
            {children}
            {review && (
                <DeliveryGroupReviewModal
                    {...review}
                    onClose={() => setReview(undefined)}
                />
            )}
        </DeliveryGroupReviewContext>
    );
}
