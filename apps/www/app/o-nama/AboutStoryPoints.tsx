import { Typography } from '@gredice/ui/Typography';
import type { ReactNode } from 'react';
import { LandingCheckItem } from '../../components/landing/LandingCheckItem';

/**
 * The list a story step's paragraph leads into, with the sentence that
 * closes it, so the three read in order on phones as well.
 */
export function AboutStoryPoints({
    points,
    closing,
}: {
    points: { key: string; content: ReactNode }[];
    closing: string;
}) {
    return (
        <div className="flex flex-col gap-4 rounded-xl bg-muted p-5 sm:p-6 dark:bg-accent">
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {points.map((point) => (
                    <LandingCheckItem key={point.key}>
                        {point.content}
                    </LandingCheckItem>
                ))}
            </ul>
            <Typography
                level="body1"
                className="border-t pt-4 text-pretty font-medium"
            >
                {closing}
            </Typography>
        </div>
    );
}
