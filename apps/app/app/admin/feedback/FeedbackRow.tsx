import type { SelectFeedback } from '@gredice/storage';
import { Chip } from '@gredice/ui/Chip';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { Typography } from '@gredice/ui/Typography';
import { feedbackScoreLabel } from './feedbackScoreLabel';

export function FeedbackRow({ feedback }: { feedback: SelectFeedback }) {
    const { data } = feedback;
    const entries =
        data == null
            ? []
            : Object.entries(
                  typeof data === 'object' ? data : { Vrijednost: data },
              );
    return (
        <li className="min-w-0 space-y-2 px-3 py-3 [overflow-wrap:anywhere] sm:px-4">
            <div className="flex flex-wrap items-center gap-2">
                <Typography
                    level="body1"
                    component="h3"
                    semiBold
                    className="min-w-0"
                >
                    {feedback.topic}
                </Typography>
                <Chip color="neutral" size="sm" variant="outlined">
                    {feedbackScoreLabel(feedback.score)}
                </Chip>
                <Typography
                    level="body3"
                    className="whitespace-nowrap text-muted-foreground"
                >
                    <LocalDateTime>{feedback.createdAt}</LocalDateTime>
                </Typography>
            </div>
            {feedback.comment && (
                <Typography
                    level="body2"
                    className="whitespace-pre-wrap [overflow-wrap:anywhere]"
                >
                    {feedback.comment}
                </Typography>
            )}
            {entries.length > 0 && (
                <details className="text-sm text-muted-foreground">
                    <summary className="w-fit cursor-pointer font-medium hover:text-foreground">
                        Tehnički podaci
                    </summary>
                    <dl className="mt-2 space-y-2 rounded-md bg-muted/40 p-3 [overflow-wrap:anywhere]">
                        {entries.map(([key, value]) => (
                            <div
                                key={key}
                                className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]"
                            >
                                <dt className="font-medium text-foreground">
                                    {key}
                                </dt>
                                <dd className="whitespace-pre-wrap font-mono text-xs">
                                    {typeof value === 'string'
                                        ? value
                                        : JSON.stringify(value, null, 2)}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </details>
            )}
        </li>
    );
}
