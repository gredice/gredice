import type { PublishedCalendarReview } from '../../lib/plants/plantEvidence';

export function CalendarReviewNote({
    review,
}: {
    review: PublishedCalendarReview;
}) {
    return (
        <details className="relative z-10 mt-1 text-xs font-normal">
            <summary className="cursor-pointer underline underline-offset-2">
                {review.region} · provjereno{' '}
                <time dateTime={review.reviewedOn}>
                    {new Date(review.reviewedOn).toLocaleDateString('hr-HR', {
                        timeZone: 'UTC',
                    })}
                </time>
            </summary>
            <p className="mt-1">
                {review.reviewer}, {review.role}
            </p>
            <p>{review.scope}</p>
            <a className="underline" href={review.sourceUrl}>
                Izvor
            </a>
        </details>
    );
}
